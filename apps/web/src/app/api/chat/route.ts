import { google } from "@ai-sdk/google";
import { createMCPClient } from "@ai-sdk/mcp";
import { convertToModelMessages, stepCountIs, streamText, type UIMessage } from "ai";
import { guardTools } from "@/lib/agent/guard-tools";
import { buildSystemPrompt } from "@/lib/agent/system-prompt";
import { fetchMe, getToken } from "@/lib/server-api";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request) {
  const token = await getToken();
  if (!token) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const me = await fetchMe(token);
  if (!me) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const { messages } = (await req.json()) as { messages: UIMessage[] };

  let mcpClient: Awaited<ReturnType<typeof createMCPClient>>;
  try {
    mcpClient = await createMCPClient({
      transport: {
        type: "http",
        url: process.env.MCP_SERVER_URL ?? "http://localhost:4100/mcp",
        headers: { Authorization: `Bearer ${token}` }, // Genie bhi wahi MCP tools use karta hai, user ke apne token ke saath
      },
    });
  } catch (err) {
    console.error("MCP connect failed", err);
    return Response.json({ error: "Ordering service unavailable" }, { status: 502 });
  }

  const tools = guardTools(await mcpClient.tools(), messages);

  const result = streamText({
    model: google(process.env.LLM_MODEL ?? "gemini-2.5-flash"),
    system: buildSystemPrompt(me),
    messages: await convertToModelMessages(messages),
    tools,
    stopWhen: stepCountIs(10),
    abortSignal: req.signal,
    onFinish: async () => {
      await mcpClient.close(); // stream khatam hone ke baad hi close
    },
    onError: async ({ error }) => {
      console.error("streamText error", error);
      await mcpClient.close();
    },
  });

  return result.toUIMessageStreamResponse({
    onError: () => "Something went wrong. Please try again.",
  });
}