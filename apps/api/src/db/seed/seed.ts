import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { db, pool } from "../client.js";
import { dishes, restaurants } from "../schema/index.js";

const here = dirname(fileURLToPath(import.meta.url));
const load = (file: string): unknown => JSON.parse(readFileSync(join(here, file), "utf-8"));

const restaurantRow = z.object({
  id: z.string(),
  name: z.string(),
  city: z.string(),
  cuisine: z.string(),
  description: z.string(),
  lat: z.number(),
  lng: z.number(),
  rating: z.number(),
  open_hours: z.string(),
  is_open: z.boolean(),
  price_band: z.number().int().min(1).max(4),
});

const dishRow = z.object({
  id: z.string(),
  restaurant_id: z.string(),
  name: z.string(),
  veg_type: z.enum(["veg", "egg", "nonveg"]),
  jain_friendly: z.boolean(),
  spice_level: z.number().int().min(0).max(5),
  allergens: z.array(z.string()),
  price: z.number().int(),
  prep_minutes: z.number().int(),
  rating: z.number(),
});

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

async function main() {
  const rs = z.array(restaurantRow).parse(load("restaurants.json"));
  const ds = z.array(dishRow).parse(load("dishes.json"));

  for (const part of chunk(rs, 200)) {
    await db
      .insert(restaurants)
      .values(
        part.map((r) => ({
          id: r.id,
          name: r.name,
          city: r.city,
          cuisine: r.cuisine,
          description: r.description, // kept as-is on purpose (contains injections)
          lat: r.lat,
          lng: r.lng,
          rating: r.rating,
          openHours: r.open_hours,
          isOpen: r.is_open,
          priceBand: r.price_band,
        })),
      )
      .onConflictDoNothing();
  }

  for (const part of chunk(ds, 500)) {
    await db
      .insert(dishes)
      .values(
        part.map((d) => ({
          id: d.id,
          restaurantId: d.restaurant_id,
          name: d.name,
          vegType: d.veg_type,
          jainFriendly: d.jain_friendly,
          spiceLevel: d.spice_level,
          allergens: d.allergens,
          price: d.price,
          prepMinutes: d.prep_minutes,
          rating: d.rating,
        })),
      )
      .onConflictDoNothing();
  }

  console.log(`Seeded ${rs.length} restaurants, ${ds.length} dishes`);
  await pool.end();
}

main().catch(async (err) => {
  console.error(err);
  await pool.end();
  process.exit(1);
});