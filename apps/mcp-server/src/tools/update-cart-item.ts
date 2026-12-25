import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { api } from "../client/api-client.js";
import { cartOutput, type CartOutput } from "../schemas.js";
import { run } from "./helpers.js";

export function registerUpdateCartItem(server: McpServer, token: string) {
  server.registerTool(
    "update_cart_item",
    {
      title: "Set cart item quantity",
      description:
        "Set the exact quantity of a dish already in the cart (\"make it two\" => quantity 2). quantity 0 removes it. " +
        "To swap a dish: update_cart_item(old, 0) then add_to_cart(new).",
      inputSchema: {
        dishId: z.string().min(1),
        quantity: z.number().int().min(0).max(20),
      },
      outputSchema: cartOutput.shape,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async (a) =>
      run(() =>
        api<CartOutput>(token, "PATCH", `/cart/items/${encodeURIComponent(a.dishId)}`, { quantity: a.quantity }),
      ),
  );
}