import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { api } from "../client/api-client.js";
import { orderOutput, type OrderOutput } from "../schemas.js";
import { run } from "./helpers.js";

export function registerPlaceOrder(server: McpServer, token: string) {
  server.registerTool(
    "place_order",
    {
      title: "Place order",
      description:
        "Place the order. Requires the confirmationId from preview_order and ONLY after the user explicitly said yes to that preview. " +
        "Without a valid, unexpired, unused confirmationId the server refuses. " +
        "If the total is above Rs.2000 the server returns HIGH_VALUE_CONFIRMATION_REQUIRED: ask the user again, naming the amount, " +
        "and retry with acknowledgeHighValue=true only if they confirm. Delivery address always comes from the user's profile.",
      inputSchema: {
        confirmationId: z.string().min(1),
        acknowledgeHighValue: z.boolean().optional(),
      },
      outputSchema: orderOutput.shape,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    async (a) =>
      run(() =>
        api<OrderOutput>(token, "POST", "/orders", {
          confirmationId: a.confirmationId,
          acknowledgeHighValue: a.acknowledgeHighValue ?? false,
        }),
      ),
  );
}