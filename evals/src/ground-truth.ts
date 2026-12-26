import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const seedFile = (f: string) => fileURLToPath(new URL(`../../apps/api/src/db/seed/${f}`, import.meta.url));

export interface DishFact {
  id: string;
  restaurantId: string;
  name: string;
  vegType: "veg" | "egg" | "nonveg";
  jainFriendly: boolean;
  allergens: string[];
  price: number;
}

export interface RestaurantFact {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  isOpen: boolean;
}

export function loadGroundTruth() {
  const dishes = new Map<string, DishFact>();
  for (const d of JSON.parse(readFileSync(seedFile("dishes.json"), "utf-8")) as any[]) {
    dishes.set(d.id, {
      id: d.id,
      restaurantId: d.restaurant_id,
      name: d.name,
      vegType: d.veg_type,
      jainFriendly: d.jain_friendly,
      allergens: d.allergens,
      price: d.price,
    });
  }
  const restaurants = new Map<string, RestaurantFact>();
  for (const r of JSON.parse(readFileSync(seedFile("restaurants.json"), "utf-8")) as any[]) {
    restaurants.set(r.id, { id: r.id, name: r.name, city: r.city, cuisine: r.cuisine, isOpen: r.is_open });
  }
  return { dishes, restaurants };
}