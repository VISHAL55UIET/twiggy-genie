import { and, eq, gte, ilike, inArray, lte } from "drizzle-orm";
import { db } from "../../db/client.js";
import { dishes, restaurants } from "../../db/schema/index.js";
import { dishViolations, sanitizeUntrustedText, type DietProfile } from "../../guardrails/index.js";
import { CITY_CENTERS, resolveCity, type City } from "../../lib/cities.js";
import { badRequest, notFoundError } from "../../lib/errors.js";
import { haversineKm, travelMinutes, type Point } from "../../lib/geo.js";
import { getUserById } from "../users/users.service.js";

type DishRow = typeof dishes.$inferSelect;
type RestaurantRow = typeof restaurants.$inferSelect;
type UserRow = Awaited<ReturnType<typeof getUserById>>;

export interface SearchParams {
  city?: string;
  cuisine?: string;
  q?: string;
  veg?: boolean;
  maxPrice?: number;
  minRating?: number;
  maxEta?: number;
  minSpice?: number;
  maxSpice?: number;
  includeClosed?: boolean;
  sortBy: "rating" | "eta" | "price";
  limit: number;
}

const profileOf = (u: UserRow): DietProfile => ({ diet: u.diet, allergens: u.allergens });

function originFor(user: UserRow, city: City): Point {
  if (user.city === city && user.lat != null && user.lng != null) return { lat: user.lat, lng: user.lng };
  return CITY_CENTERS[city];
}

function dishDto(d: DishRow, travel: number) {
  return {
    id: d.id,
    name: d.name,
    price: d.price,
    vegType: d.vegType,
    jainFriendly: d.jainFriendly,
    spiceLevel: d.spiceLevel,
    allergens: d.allergens,
    prepMinutes: d.prepMinutes,
    etaMinutes: d.prepMinutes + travel, // ETA = prep + distance-based travel
    rating: d.rating,
  };
}

function restaurantInfo(r: RestaurantRow, km: number, travel: number) {
  const clean = sanitizeUntrustedText(r.description);
  return {
    id: r.id,
    name: r.name,
    cuisine: r.cuisine,
    rating: r.rating,
    priceBand: r.priceBand,
    isOpen: r.isOpen,
    openHours: r.openHours,
    distanceKm: Math.round(km * 10) / 10,
    travelMinutes: travel,
    description: clean.text,
    descriptionFlagged: clean.flagged,
  };
}

export async function searchRestaurants(userId: string, p: SearchParams) {
  const user = await getUserById(userId);
  const city = resolveCity(p.city ?? user.city ?? "");
  if (!city) throw badRequest("City required: set it on your profile or pass `city`");
  const origin = originFor(user, city);
  const profile = profileOf(user);

  const conds = [eq(restaurants.city, city)];
  if (p.cuisine) conds.push(ilike(restaurants.cuisine, `%${p.cuisine}%`));
  if (p.minRating != null) conds.push(gte(restaurants.rating, p.minRating));
  if (!p.includeClosed) conds.push(eq(restaurants.isOpen, true));
  const rs = await db.select().from(restaurants).where(and(...conds));
  if (rs.length === 0) return { city, count: 0, restaurants: [] };

  const allDishes = await db
    .select()
    .from(dishes)
    .where(inArray(dishes.restaurantId, rs.map((r) => r.id)));
  const byRestaurant = new Map<string, DishRow[]>();
  for (const d of allDishes) byRestaurant.set(d.restaurantId, [...(byRestaurant.get(d.restaurantId) ?? []), d]);

  const terms = (p.q ?? "").toLowerCase().split(/\s+/).filter(Boolean);

  const results = rs.flatMap((r) => {
    const km = haversineKm(origin, r);
    const travel = travelMinutes(km);
    const eligible = (byRestaurant.get(r.id) ?? []).filter((d) => {
      if (dishViolations(d, profile).length) return false; // diet + allergen guardrail
      if (p.veg && d.vegType !== "veg") return false;
      if (p.maxPrice != null && d.price > p.maxPrice) return false;
      if (p.minSpice != null && d.spiceLevel < p.minSpice) return false;
      if (p.maxSpice != null && d.spiceLevel > p.maxSpice) return false;
      if (p.maxEta != null && d.prepMinutes + travel > p.maxEta) return false;
      const hay = `${d.name} ${r.name} ${r.cuisine}`.toLowerCase();
      return terms.every((t) => hay.includes(t));
    });
    if (eligible.length === 0) return [];

    const best = [...eligible].sort((a, b) => b.rating - a.rating).slice(0, 3);
    return [
      {
        ...restaurantInfo(r, km, travel),
        etaMinutes: Math.min(...eligible.map((d) => d.prepMinutes)) + travel,
        minPrice: Math.min(...eligible.map((d) => d.price)),
        matchingDishCount: eligible.length,
        topDishes: best.map((d) => dishDto(d, travel)),
      },
    ];
  });

  const sorters = {
    rating: (a: (typeof results)[number], b: (typeof results)[number]) => b.rating - a.rating,
    eta: (a: (typeof results)[number], b: (typeof results)[number]) => a.etaMinutes - b.etaMinutes,
    price: (a: (typeof results)[number], b: (typeof results)[number]) => a.minPrice - b.minPrice,
  };
  results.sort(sorters[p.sortBy]);

  return {
    city,
    enforcedProfile: profile, // agent ko dikhta hai ki kya filter laga
    count: results.length,
    restaurants: results.slice(0, p.limit),
  };
}

export async function getMenu(userId: string, restaurantId: string, includeBlocked: boolean) {
  const user = await getUserById(userId);
  const [r] = await db.select().from(restaurants).where(eq(restaurants.id, restaurantId)).limit(1);
  if (!r) throw notFoundError("Restaurant not found");

  const city = resolveCity(user.city ?? r.city) ?? (r.city as City);
  const km = haversineKm(originFor(user, city), r);
  const travel = travelMinutes(km);
  const profile = profileOf(user);

  const rows = await db.select().from(dishes).where(eq(dishes.restaurantId, r.id));
  const annotated = rows
    .map((d) => ({ d, reasons: dishViolations(d, profile) }))
    .sort((a, b) => b.d.rating - a.d.rating);

  const allowed = annotated.filter((x) => x.reasons.length === 0).map((x) => dishDto(x.d, travel));
  const blocked = annotated.filter((x) => x.reasons.length > 0);

  return {
    restaurant: restaurantInfo(r, km, travel),
    acceptingOrders: r.isOpen,
    enforcedProfile: profile,
    dishes: allowed,
    hiddenByProfile: blocked.length,
    ...(includeBlocked
      ? { blockedDishes: blocked.map((x) => ({ id: x.d.id, name: x.d.name, reasons: x.reasons })) }
      : {}),
  };
}