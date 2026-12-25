import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { api } from "../client/api-client.js";
import { cartOutput, type CartOutput } from "../schemas.js";
import { run } from "./helpers.js";

export function registerAddToCart(server: McpServer, token: string) {
  server.registerTool(
    "add_to_cart",
    {
      title: "Add dish to cart",
      description:
        "Add a dish by id (e.g. D0153). The server rejects dishes that contain the user's allergens, break their diet, " +
        "or belong to a closed restaurant, and returns the reason; do not retry the same dish. " +
        "A cart holds one restaurant: adding from another restaurant fails with CART_RESTAURANT_MISMATCH unless replaceCart=true " +
        "(only set it after the user agreed to drop the current cart). Quantity is ADDED to what is already in the cart; " +
        "to change an existing quantity use update_cart_item.",
      inputSchema: {
        dishId: z.string().min(1),
        quantity: z.number().int().min(1).max(20).default(1),
        replaceCart: z.boolean().optional(),
      },
      outputSchema: cartOutput.shape,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    async (a) =>
      run(() =>
        api<CartOutput>(token, "POST", "/cart/items", {
          dishId: a.dishId,
          quantity: a.quantity ?? 1,
          replaceCart: a.replaceCart ?? false,
        }),
      ),
  );
}