import { randomBytes } from "node:crypto";
import { and, asc, desc, eq, gt, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "../../db/client.js";
import { dishes, restaurants } from "../../db/schema/index.js";
import { groupCarts, groupItems } from "../../db/schema/group-carts.js";
import { dishViolations } from "../../guardrails/index.js";
import { AppError, badRequest, notFoundError } from "../../lib/errors.js";
import { MAX_QTY_PER_ITEM, addToCart, loadCart, viewCart } from "../cart/cart.service.js";
import { getUserById } from "../users/users.service.js";

export const GROUP_TTL_MS = 2 * 60 * 60 * 1000;
export const MAX_GROUP_UNITS = 100;

type Profile = Parameters<typeof dishViolations>[1];
type GroupRow = typeof groupCarts.$inferSelect;

const isUuid = (s: string) => z.uuid().safeParse(s).success;

async function findGroup(token: string): Promise<GroupRow> {
  const [g] = await db.select().from(groupCarts).where(eq(groupCarts.inviteToken, token)).limit(1);
  if (!g) throw notFoundError("Group order not found");
  return g;
}

/** Expiry is computed on read, so no cron job is needed. */
function effectiveStatus(g: GroupRow): GroupRow["status"] {
  return g.status === "OPEN" && g.expiresAt.getTime() <= Date.now() ? "EXPIRED" : g.status;
}

function summary(g: GroupRow) {
  return {
    token: g.inviteToken,
    sharePath: `/group/${g.inviteToken}`,
    status: effectiveStatus(g),
    expiresAt: g.expiresAt.toISOString(),
    restaurantId: g.restaurantId,
  };
}

/** Host starts a group. Restaurant comes from the host's cart unless passed. Idempotent while OPEN. */
export async function createGroup(userId: string, restaurantId?: string) {
  let rid = restaurantId;
  if (!rid) {
    const { restaurant } = await loadCart(db, userId);
    rid = restaurant?.id;
  }
  if (!rid) throw badRequest("Add a dish from the restaurant to your cart first, or pass restaurantId");

  const [restaurant] = await db.select().from(restaurants).where(eq(restaurants.id, rid)).limit(1);
  if (!restaurant) throw notFoundError("Restaurant not found");
  if (!restaurant.isOpen) {
    throw new AppError(409, "RESTAURANT_CLOSED", `${restaurant.name} is closed and cannot take orders`);
  }

  const [existing] = await db
    .select()
    .from(groupCarts)
    .where(
      and(
        eq(groupCarts.hostUserId, userId),
        eq(groupCarts.restaurantId, rid),
        eq(groupCarts.status, "OPEN"),
        gt(groupCarts.expiresAt, new Date()),
      ),
    )
    .orderBy(desc(groupCarts.createdAt))
    .limit(1);
  if (existing) return summary(existing);

  const [created] = await db
    .insert(groupCarts)
    .values({
      hostUserId: userId,
      restaurantId: rid,
      inviteToken: randomBytes(16).toString("base64url"),
      expiresAt: new Date(Date.now() + GROUP_TTL_MS),
    })
    .returning();
  return summary(created!);
}

/** Public view for anyone holding the link. Never exposes the host's profile. */
export async function getGroupView(token: string) {
  const g = await findGroup(token);
  const status = effectiveStatus(g);

  const [restaurant] = await db.select().from(restaurants).where(eq(restaurants.id, g.restaurantId)).limit(1);
  const host = await getUserById(g.hostUserId);
  const hostProfile: Profile = { diet: host.diet, allergens: host.allergens };

  const menuRows = await db.select().from(dishes).where(eq(dishes.restaurantId, g.restaurantId)).orderBy(asc(dishes.name));
  const items = await db
    .select({
      id: groupItems.id,
      dishId: groupItems.dishId,
      quantity: groupItems.quantity,
      addedByName: groupItems.addedByName,
      dishName: dishes.name,
      price: dishes.price,
    })
    .from(groupItems)
    .innerJoin(dishes, eq(groupItems.dishId, dishes.id))
    .where(eq(groupItems.groupCartId, g.id))
    .orderBy(asc(groupItems.createdAt));

  const people = new Map<string, { name: string; subtotal: number; items: typeof items }>();
  let total = 0;
  let itemCount = 0;
  for (const it of items) {
    const line = it.price * it.quantity;
    total += line;
    itemCount += it.quantity;
    const p = people.get(it.addedByName) ?? { name: it.addedByName, subtotal: 0, items: [] };
    p.subtotal += line;
    p.items.push(it);
    people.set(it.addedByName, p);
  }

  return {
    group: {
      status,
      expiresAt: g.expiresAt.toISOString(),
      hostName: (host.name ?? "").trim().split(" ")[0] || "Host",
    },
    restaurant: restaurant
      ? { id: restaurant.id, name: restaurant.name, isOpen: restaurant.isOpen, city: restaurant.city }
      : null,
    menu: menuRows.map((d) => ({
      id: d.id,
      name: d.name,
      price: d.price,
      vegType: d.vegType,
      jainFriendly: d.jainFriendly,
      spiceLevel: d.spiceLevel,
      allergens: d.allergens,
      rating: d.rating,
      prepMinutes: d.prepMinutes,
      // generic on purpose: do not leak the host's allergens or diet to link holders
      available: dishViolations(d, hostProfile).length === 0,
    })),
    people: [...people.values()],
    total,
    itemCount,
  };
}

export interface AddGroupItemInput {
  dishId: string;
  quantity: number;
  name: string;
  /** Optional: the friend's own diet/allergens, checked on top of the host's. */
  profile?: Profile;
}

export async function addGroupItem(token: string, input: AddGroupItemInput) {
  const g = await findGroup(token);
  const status = effectiveStatus(g);
  if (status === "EXPIRED") throw new AppError(410, "GROUP_EXPIRED", "This group link has expired");
  if (status !== "OPEN") {
    throw new AppError(
      409,
      "GROUP_CLOSED",
      status === "PLACED" ? "The host already placed this order" : "The host has locked this group order",
    );
  }

  const [restaurant] = await db.select().from(restaurants).where(eq(restaurants.id, g.restaurantId)).limit(1);
  if (!restaurant?.isOpen) throw new AppError(409, "RESTAURANT_CLOSED", "The restaurant is closed right now");

  const [dish] = await db
    .select()
    .from(dishes)
    .where(and(eq(dishes.id, input.dishId), eq(dishes.restaurantId, g.restaurantId)))
    .limit(1);
  if (!dish) throw notFoundError("Dish not found for this restaurant");

  // GUARDRAILS in code. The order is placed under the host's profile, so the host's rules always apply.
  const host = await getUserById(g.hostUserId);
  if (dishViolations(dish, { diet: host.diet, allergens: host.allergens }).length) {
    throw new AppError(
      422,
      "GUARDRAIL_VIOLATION",
      `"${dish.name}" can't be part of this order because it doesn't fit the host's dietary rules`,
      { dishId: dish.id },
    );
  }
  if (input.profile) {
    const reasons = dishViolations(dish, input.profile);
    if (reasons.length) {
      throw new AppError(422, "GUARDRAIL_VIOLATION", `"${dish.name}" doesn't fit your profile: ${reasons.join("; ")}`, {
        dishId: dish.id,
        reasons,
      });
    }
  }

  const [units] = await db
    .select({ n: sql<number>`coalesce(sum(${groupItems.quantity}), 0)::int` })
    .from(groupItems)
    .where(eq(groupItems.groupCartId, g.id));
  if ((units?.n ?? 0) + input.quantity > MAX_GROUP_UNITS) {
    throw new AppError(409, "GROUP_FULL", `A group order can hold at most ${MAX_GROUP_UNITS} items`);
  }

  await db
    .insert(groupItems)
    .values({ groupCartId: g.id, dishId: dish.id, quantity: input.quantity, addedByName: input.name })
    .onConflictDoUpdate({
      target: [groupItems.groupCartId, groupItems.dishId, groupItems.addedByName],
      set: { quantity: sql`least(${MAX_QTY_PER_ITEM}::int, ${groupItems.quantity} + ${input.quantity}::int)` },
    });

  return getGroupView(token);
}

/** A friend takes one unit back out of their own picks. */
export async function removeGroupItem(token: string, itemId: string, name: string) {
  const g = await findGroup(token);
  if (effectiveStatus(g) !== "OPEN") throw new AppError(409, "GROUP_CLOSED", "This group order is no longer open");
  if (!isUuid(itemId)) throw notFoundError("Item not found");

  const [item] = await db
    .select()
    .from(groupItems)
    .where(and(eq(groupItems.id, itemId), eq(groupItems.groupCartId, g.id), eq(groupItems.addedByName, name)))
    .limit(1);
  if (!item) throw notFoundError("Item not found");

  if (item.quantity > 1) {
    await db.update(groupItems).set({ quantity: item.quantity - 1 }).where(eq(groupItems.id, item.id));
  } else {
    await db.delete(groupItems).where(eq(groupItems.id, item.id));
  }
  return getGroupView(token);
}

/**
 * Host moves everyone's picks into their real cart. Each dish goes through addToCart,
 * so a dish that breaks the host's profile is skipped with a reason, never silently added.
 * After a successful import the group is LOCKED so the cart can't drift from what was previewed.
 */
export async function importToHostCart(userId: string, token: string, replaceCart = false) {
  const g = await findGroup(token);
  if (g.hostUserId !== userId) {
    throw new AppError(403, "NOT_GROUP_HOST", "Only the host can add this group order to their cart");
  }
  const status = effectiveStatus(g);
  if (status === "EXPIRED") throw new AppError(410, "GROUP_EXPIRED", "This group link has expired");
  if (status === "PLACED") throw new AppError(409, "GROUP_ALREADY_PLACED", "This group order was already placed");
  if (status === "LOCKED") {
    throw new AppError(409, "GROUP_ALREADY_IMPORTED", "This group order is already in your cart. Start a new group to add more.");
  }

  const rows = await db
    .select({
      dishId: groupItems.dishId,
      name: dishes.name,
      quantity: sql<number>`sum(${groupItems.quantity})::int`,
    })
    .from(groupItems)
    .innerJoin(dishes, eq(groupItems.dishId, dishes.id))
    .where(eq(groupItems.groupCartId, g.id))
    .groupBy(groupItems.dishId, dishes.name);
  if (rows.length === 0) throw new AppError(400, "GROUP_EMPTY", "Nobody has added anything yet");

  const added: { dishId: string; name: string; quantity: number }[] = [];
  const skipped: { dishId: string; name: string; reason: string }[] = [];

  for (const r of rows) {
    try {
      await addToCart(userId, r.dishId, r.quantity, replaceCart);
      added.push({ dishId: r.dishId, name: r.name, quantity: r.quantity });
    } catch (err) {
      if (!(err instanceof AppError)) throw err;
      // These abort the whole import: nothing meaningful can be added.
      if (err.code === "CART_RESTAURANT_MISMATCH" || err.code === "RESTAURANT_CLOSED") throw err;
      skipped.push({ dishId: r.dishId, name: r.name, reason: err.message });
    }
  }

  if (added.length > 0) {
    await db.update(groupCarts).set({ status: "LOCKED" }).where(eq(groupCarts.id, g.id));
  }
  return { added, skipped, cart: await viewCart(userId) };
}