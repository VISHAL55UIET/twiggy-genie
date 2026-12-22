import { boolean, doublePrecision, index, pgTable, real, smallint, text } from "drizzle-orm/pg-core";

export const restaurants = pgTable(
  "restaurants",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    city: text("city").notNull(),
    cuisine: text("cuisine").notNull(),
    description: text("description").notNull(),
    lat: doublePrecision("lat").notNull(),
    lng: doublePrecision("lng").notNull(),
    rating: real("rating").notNull(),
    openHours: text("open_hours").notNull(),
    isOpen: boolean("is_open").notNull(),
    priceBand: smallint("price_band").notNull(),
  },
  (t) => [index("restaurants_city_idx").on(t.city), index("restaurants_cuisine_idx").on(t.cuisine)],
);