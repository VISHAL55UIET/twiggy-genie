import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { api } from "../client/api-client.js";
import { cartOutput, type CartOutput } from "../schemas.js";
import { run } from "./helpers.js";

export function registerClearCart(server: McpServer, token: string) {
  server.registerTool(
    "clear_cart",
    {
      title: "Clear cart",
      description: "Remove everything from the cart. Only when the user asks to start over.",
      inputSchema: {},
      outputSchema: cartOutput.shape,
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
    },
    async () => run(() => api<CartOutput>(token, "DELETE", "/cart")),
  );
}