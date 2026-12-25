import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { api } from "../client/api-client.js";
import { orderOutput, type OrderOutput } from "../schemas.js";
import { run } from "./helpers.js";

export function registerTrackOrder(server: McpServer, token: string) {
  server.registerTool(
    "track_order",
    {
      title: "Track order",
      description:
        "Current status of one of the user's orders: PLACED, ACCEPTED, PREPARING, OUT_FOR_DELIVERY, DELIVERED or CANCELLED, with remaining ETA.",
      inputSchema: { orderId: z.string().min(1) },
      outputSchema: orderOutput.shape,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async (a) => run(() => api<OrderOutput>(token, "GET", `/orders/${encodeURIComponent(a.orderId)}`)),
  );
}