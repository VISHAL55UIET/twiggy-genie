import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { api } from "../client/api-client.js";
import { orderOutput, type OrderOutput } from "../schemas.js";
import { run } from "./helpers.js";

export function registerCancelOrder(server: McpServer, token: string) {
  server.registerTool(
    "cancel_order",
    {
      title: "Cancel order",
      description:
        "Cancel an order. Only possible while PLACED or ACCEPTED; later it fails with CANNOT_CANCEL. Confirm with the user first.",
      inputSchema: { orderId: z.string().min(1) },
      outputSchema: orderOutput.shape,
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
    },
    async (a) => run(() => api<OrderOutput>(token, "POST", `/orders/${encodeURIComponent(a.orderId)}/cancel`)),
  );
}