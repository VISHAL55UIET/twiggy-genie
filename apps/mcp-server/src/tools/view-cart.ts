import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { api } from "../client/api-client.js";
import { cartOutput, type CartOutput } from "../schemas.js";
import { run } from "./helpers.js";

export function registerViewCart(server: McpServer, token: string) {
  server.registerTool(
    "view_cart",
    {
      title: "View cart",
      description:
        "Current cart with line totals, total, the user's budget and flags: overBudget, requiresHighValueConfirmation (total above Rs.2000), " +
        "and `issues` (e.g. restaurant closed).",
      inputSchema: {},
      outputSchema: cartOutput.shape,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async () => run(() => api<CartOutput>(token, "GET", "/cart")),
  );
}