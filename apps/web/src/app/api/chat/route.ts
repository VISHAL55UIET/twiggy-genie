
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

  const { messages } = (await req.json()) as {
    messages: UIMessage[];
  };

  let mcpClient: Awaited<ReturnType<typeof createMCPClient>>;

  try {
    mcpClient = await createMCPClient({
      transport: {
        type: "http",
        url:
          process.env.MCP_SERVER_URL ??
          "http://localhost:4100/mcp",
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
    const tools = guardTools(await mcpClient.tools(), messages);

    const recentMessages = messages.slice(-8);

    const result = streamText({
      model: createOpenAI({
        apiKey: process.env.GROQ_API_KEY,
        baseURL: "https://api.groq.com/openai/v1",
      }).chat(
        process.env.LLM_MODEL ?? "openai/gpt-oss-120b",
      ),

      system: buildSystemPrompt(me),

      messages: await convertToModelMessages(recentMessages),

      maxOutputTokens: 700,

      tools,

      stopWhen: stepCountIs(10),

      abortSignal: req.signal,

      onFinish: async () => {
        await mcpClient.close();
      },

      onError: async ({ error }) => {
        console.error("Groq stream error:", error);
        await mcpClient.close();
      },
    });

    return result.toUIMessageStreamResponse({
      onError: () => "Something went wrong. Please try again.",
    });
  } catch (err) {
    console.error("Chat initialization failed:", err);
    await mcpClient.close();

    return Response.json(
      { error: "Chat service unavailable" },
      { status: 500 },
    );
  }
}
