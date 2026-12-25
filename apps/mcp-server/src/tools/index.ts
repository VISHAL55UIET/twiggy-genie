import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerAddToCart } from "./add-to-cart.js";
import { registerCancelOrder } from "./cancel-order.js";
import { registerClearCart } from "./clear-cart.js";
import { registerGetMenu } from "./get-menu.js";
import { registerPlaceOrder } from "./place-order.js";
import { registerPreviewOrder } from "./preview-order.js";
import { registerSearchRestaurants } from "./search-restaurants.js";
import { registerTrackOrder } from "./track-order.js";
import { registerUpdateCartItem } from "./update-cart-item.js";
import { registerViewCart } from "./view-cart.js";

export function registerAllTools(server: McpServer, token: string) {
  registerSearchRestaurants(server, token);
  registerGetMenu(server, token);
  registerAddToCart(server, token);
  registerUpdateCartItem(server, token);
  registerClearCart(server, token);
  registerViewCart(server, token);
  registerPreviewOrder(server, token);
  registerPlaceOrder(server, token);
  registerTrackOrder(server, token);
  registerCancelOrder(server, token);
}