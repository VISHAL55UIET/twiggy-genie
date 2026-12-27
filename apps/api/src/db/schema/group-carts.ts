import { index, integer, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { dishes } from "./dishes.js";
import { restaurants } from "./restaurants.js";
import { users } from "./users.js";

export const groupCarts = pgTable("group_carts", {
  id: uuid("id").defaultRandom().primaryKey(),
  hostUserId: uuid("host_user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  restaurantId: text("restaurant_id")
    .notNull()
    .references(() => restaurants.id, { onDelete: "cascade" }),
  inviteToken: text("invite_token").notNull().unique(),
  status: text("status", { enum: ["OPEN", "LOCKED", "PLACED", "EXPIRED"] })
    .notNull()
    .default("OPEN"),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

/**
 * Friends' picks live here, NOT in cart_items. They only reach the host's real cart
 * through the host's explicit "import", which runs every item through the normal
 * addToCart guardrails (allergen, diet, closed restaurant, quantity caps).
 * One row per (group, dish, person) so the per-person breakdown survives duplicates.
 */
export const groupItems = pgTable(
  "group_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    groupCartId: uuid("group_cart_id")
      .notNull()
      .references(() => groupCarts.id, { onDelete: "cascade" }),
    dishId: text("dish_id")
      .notNull()
      .references(() => dishes.id),
    quantity: integer("quantity").notNull().default(1),
    addedByName: text("added_by_name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    unique("group_items_group_dish_person_uq").on(t.groupCartId, t.dishId, t.addedByName),
    index("group_items_group_idx").on(t.groupCartId),
  ],
);