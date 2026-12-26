import { integer, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { dishes } from "./dishes.js";
import { groupCarts } from "./group-carts.js";
import { restaurants } from "./restaurants.js";
import { users } from "./users.js";

export const carts = pgTable("carts", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: "cascade" }),
  restaurantId: text("restaurant_id").references(() => restaurants.id),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const cartItems = pgTable(
  "cart_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    cartId: uuid("cart_id")
      .notNull()
      .references(() => carts.id, { onDelete: "cascade" }),
    groupCartId: uuid("group_cart_id").references(() => groupCarts.id, { onDelete: "cascade" }),
    dishId: text("dish_id")
      .notNull()
      .references(() => dishes.id),
    quantity: integer("quantity").notNull().default(1),
    addedByName: text("added_by_name"),
  },
  (t) => [unique("cart_items_cart_dish_uq").on(t.cartId, t.dishId)],
);