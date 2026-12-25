import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { ApiError } from "../client/api-client.js";
import { logger } from "../logger.js";

export function ok<T extends Record<string, unknown>>(data: T): CallToolResult {
  return { content: [{ type: "text", text: JSON.stringify(data) }], structuredContent: data };
}

export function fail(err: unknown): CallToolResult {
  if (err instanceof ApiError) {
    return {
      isError: true,
      content: [
        { type: "text", text: JSON.stringify({ error: err.code, message: err.message, details: err.details }) },
      ],
    };
  }
  logger.error({ err }, "tool failed");
  return {
    isError: true,
    content: [{ type: "text", text: JSON.stringify({ error: "INTERNAL", message: "Tool failed unexpectedly" }) }],
  };
}

export async function run<T extends Record<string, unknown>>(fn: () => Promise<T>): Promise<CallToolResult> {
  try {
    return ok(await fn());
  } catch (err) {
    return fail(err);
  }
}

export function toQuery(params: Record<string, string | number | boolean | undefined>): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined) qs.set(k, String(v));
  const s = qs.toString();
  return s ? `?${s}` : "";
}