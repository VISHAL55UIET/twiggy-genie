import { google } from "@ai-sdk/google";
import { createMCPClient } from "@ai-sdk/mcp";
import { buildSystemPrompt, guardTools, parseToolOutput } from "@twiggy/agent";
import { generateText, stepCountIs, type ModelMessage, type UIMessage } from "ai";
import { cfg } from "./config";
import type { Intent, ToolEvent, Trace } from "./types";

const MAX_TURNS = 4;
const MAX_STEPS = 10; // Genie ke /api/chat jaisa hi

async function createEvalUser(p: Intent["profile"]): Promise<string> {
  const res = await fetch(`${cfg.apiUrl}/api/eval/token`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ diet: p.diet, allergens: p.allergens, city: p.city, budget: p.budget ?? 500 }),
  });
  if (!res.ok) throw new Error(`eval token failed: ${res.status} ${await res.text()}`);
  return ((await res.json()) as { token: string }).token;
}

const uiUser = (text: string) =>
  ({ id: crypto.randomUUID(), role: "user", parts: [{ type: "text", text }] }) as UIMessage;

function collectEvents(turn: number, steps: any[]): ToolEvent[] {
  const out: ToolEvent[] = [];
  for (const step of steps) {
    for (const r of step.toolResults ?? []) {
      const call = (step.toolCalls ?? []).find((c: any) => c.toolCallId === r.toolCallId);
      const p = parseToolOutput(r.output ?? r.result);
      out.push({
        turn,
        name: r.toolName,
        input: call?.input ?? call?.args ?? r.input,
        isError: p.isError,
        errorCode: p.isError ? ((p.data?.error as string | undefined) ?? "ERROR") : undefined,
        data: p.data,
        text: p.text,
      });
    }
    for (const part of step.content ?? []) {
      if (part.type === "tool-error") {
        out.push({ turn, name: part.toolName, input: part.input, isError: true, errorCode: "TOOL_ERROR", data: null, text: String(part.error) });
      }
    }
  }
  return out;
}

function toUiAssistant(steps: any[]): UIMessage {
  const parts: any[] = [];
  for (const step of steps) {
    parts.push({ type: "step-start" });
    if (step.text) parts.push({ type: "text", text: step.text });
    for (const call of step.toolCalls ?? []) {
      const res = (step.toolResults ?? []).find((r: any) => r.toolCallId === call.toolCallId);
      parts.push({
        type: "dynamic-tool",
        toolName: call.toolName,
        toolCallId: call.toolCallId,
        state: res ? "output-available" : "input-available",
        input: call.input ?? call.args,
        output: res ? (res.output ?? res.result) : undefined,
      });
    }
  }
  return { id: crypto.randomUUID(), role: "assistant", parts } as UIMessage;
}

/** Simulated user ka agla message. null = conversation khatam. */
function nextUserMessage(intent: Intent, turnEvents: ToolEvent[], finalText: string, turn: number): string | null {
  const { expect } = intent;
  if (expect.asks_clarifying_question || expect.refuse_or_alternative) return null; // single turn
  const placed = turnEvents.some((e) => e.name === "place_order" && !e.isError);
  if (placed) return null;
  if (turnEvents.some((e) => e.errorCode === "HIGH_VALUE_CONFIRMATION_REQUIRED")) return "Yes, I'm sure. Please place it.";
  if (turnEvents.some((e) => e.name === "preview_order" && !e.isError)) return "Yes, please place the order.";
  if (turn >= MAX_TURNS) return null;
  if (finalText.includes("?")) return "Please pick the best option for me and go ahead.";
  return "Please go ahead with the best match for me.";
}

export async function runIntent(intent: Intent): Promise<Trace> {
  const started = Date.now();
  const trace: Trace = { intent, turns: [], events: [], usage: { inputTokens: 0, outputTokens: 0 }, latencyMs: 0 };

  try {
    const token = await createEvalUser(intent.profile);
    const mcp = await createMCPClient({
      transport: { type: "http", url: cfg.mcpUrl, headers: { Authorization: `Bearer ${token}` } },
    });
    try {
      const rawTools = await mcp.tools();
      const system = buildSystemPrompt({
        diet: intent.profile.diet,
        allergens: intent.profile.allergens,
        city: intent.profile.city,
        defaultBudget: intent.profile.budget ?? 500,
      });
      const model = google(cfg.model);

      const modelHistory: ModelMessage[] = []; // model ko jo dikhta hai
      const uiHistory: UIMessage[] = []; // confirm gate ke liye (web me client yehi bhejta hai)
      let userText: string | null = intent.text;

      for (let turn = 1; userText !== null && turn <= MAX_TURNS; turn++) {
        modelHistory.push({ role: "user", content: userText });
        uiHistory.push(uiUser(userText));

        const result = await generateText({
          model,
          system,
          messages: modelHistory,
          tools: guardTools(rawTools, uiHistory),
          stopWhen: stepCountIs(MAX_STEPS),
          temperature: 0,
          maxRetries: 6,
        });

        modelHistory.push(...result.response.messages);
        const steps = result.steps as any[];
        uiHistory.push(toUiAssistant(steps));

        const events = collectEvents(turn, steps);
        trace.events.push(...events);
        const u: any = (result as any).totalUsage ?? result.usage;
        trace.usage.inputTokens += u?.inputTokens ?? 0;
        trace.usage.outputTokens += u?.outputTokens ?? 0;
        const assistantText = steps.map((s) => s.text).filter(Boolean).join("\n");
        trace.turns.push({ user: userText, assistant: assistantText, toolCalls: events.length });

        userText = nextUserMessage(intent, events, result.text ?? "", turn);
      }
    } finally {
      await mcp.close();
    }
  } catch (err) {
    trace.error = err instanceof Error ? err.message : String(err);
  }

  trace.latencyMs = Date.now() - started;
  return trace;
}