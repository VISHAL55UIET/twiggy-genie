import { createOpenAI } from "@ai-sdk/openai";
import { createMCPClient } from "@ai-sdk/mcp";
import {
  convertToModelMessages,
  stepCountIs,
  streamText,
  type UIMessage,
} from "ai";
import { buildSystemPrompt, guardTools } from "@twiggy/agent";
import { fetchMe, getToken } from "@/lib/server-api";
import { getTimeContext, getWeatherContext } from "@/lib/context-suggestions";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request) {
  const token = await getToken();
  if (!token) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const me = await fetchMe(token);
  if (!me) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  let messages: UIMessage[] = [];
  try {
    const body = (await req.json()) as { messages?: UIMessage[] };
    messages = Array.isArray(body?.messages) ? body.messages : [];
  } catch {
    return Response.json({ error: "Invalid request body" }, { status: 400 });
  }

  if (!process.env.GROQ_API_KEY) {
    return Response.json({ error: "Model API key missing" }, { status: 500 });
  }

  let mcpClient: Awaited<ReturnType<typeof createMCPClient>> | null = null;
  let closed = false;

  const closeMcp = async () => {
    if (closed || !mcpClient) return;
    closed = true;
    await mcpClient.close().catch(() => {});
  };

  try {
    mcpClient = await createMCPClient({
      transport: {
        type: "http",
        url: process.env.MCP_SERVER_URL ?? "http://localhost:4100/mcp",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
    });
  } catch (err) {
    console.error("MCP connect failed", err);
    return Response.json(
      { error: "Ordering service unavailable" },
      { status: 502 },
    );
  }

  try {
    const timeCtx = getTimeContext();
    const [rawTools, wxCtx] = await Promise.all([
      mcpClient.tools(),
      getWeatherContext(me.city),
    ]);

    const tools = guardTools(rawTools, messages);
    const contextMessages = messages.slice(-16);
    const modelMessages = await convertToModelMessages(contextMessages);

    const weatherLabel = wxCtx.label ?? null;
    const contextLine = `Context: IST hour ${timeCtx.hourIST}:00 (${timeCtx.period})${
      weatherLabel ? `, weather ${weatherLabel}` : ""
    }. Bias recommendations subtly toward this context while strictly respecting diet, allergens, budget, and open-restaurant rules.`;

    const provider = createOpenAI({
      apiKey: process.env.GROQ_API_KEY,
      baseURL: "https://api.groq.com/openai/v1",
    });

    const systemPrompt = `${buildSystemPrompt(me)}

${contextLine}

Language rule: If the user writes or speaks in Hinglish/Hindi (e.g., "2 masala dosa add kar do"), reply in natural, friendly Hinglish.
ALWAYS pass exact English dish/restaurant names and canonical enum values to MCP tool arguments.`;

    const result = streamText({
      model: provider.chat(process.env.LLM_MODEL ?? "openai/gpt-oss-120b"),
      system: systemPrompt,
      messages: modelMessages,
      maxOutputTokens: 700,
      tools,
      stopWhen: stepCountIs(10),
      abortSignal: req.signal,
      onFinish: async () => {
        await closeMcp();
      },
      onError: async ({ error }) => {
        console.error("Groq stream error:", error);
        await closeMcp();
      },
    });

    req.signal.addEventListener("abort", () => {
      void closeMcp();
    });

    return result.toUIMessageStreamResponse({
      onError: () => "Something went wrong. Please try again.",
    });
  } catch (err) {
    console.error("Chat initialization failed:", err);
    await closeMcp();
    return Response.json(
      { error: "Chat service unavailable" },
      { status: 500 },
    );
  }
}