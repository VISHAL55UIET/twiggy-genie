export type AnyPart = { type: string; [k: string]: unknown };

export interface ToolPartInfo {
  name: string;
  state: string;
  input: unknown;
  output: unknown;
  errorText?: string;
}

/** MCP tools "dynamic-tool" part banate hain, static tools "tool-<name>". Dono handle. */
export function toolPartInfo(part: AnyPart): ToolPartInfo | null {
  let name: string;
  if (part.type === "dynamic-tool") name = String(part.toolName);
  else if (part.type.startsWith("tool-")) name = part.type.slice(5);
  else return null;
  return {
    name,
    state: String(part.state),
    input: part.input,
    output: part.output,
    errorText: typeof part.errorText === "string" ? part.errorText : undefined,
  };
}

export interface ParsedOutput {
  isError: boolean;
  data: Record<string, unknown> | null;
  text: string;
}

/** MCP CallToolResult ko plain object me badalta hai. */
export function parseToolOutput(output: unknown, errorText?: string): ParsedOutput {
  const o = output as
    | { isError?: boolean; structuredContent?: Record<string, unknown>; content?: { type: string; text?: string }[] }
    | undefined;
  const text = o?.content?.find((c) => c.type === "text")?.text ?? errorText ?? "";
  let data: Record<string, unknown> | null = o?.structuredContent ?? null;
  if (!data && text) {
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      data = null;
    }
  }
  return { isError: Boolean(o?.isError) || Boolean(errorText), data, text };
}