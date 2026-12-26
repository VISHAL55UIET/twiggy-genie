import { pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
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