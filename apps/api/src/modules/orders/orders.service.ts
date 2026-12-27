import { and, desc, eq, gt, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import { env } from "../../config/env.js";
import { db } from "../../db/client.js";
import { cartItems, carts, groupCarts, orderConfirmations, orderItems, orders, restaurants } from "../../db/schema/index.js";
import { dishViolations } from "../../guardrails/index.js";
import type { DbLike } from "../../lib/db-types.js";
import { AppError, notFoundError } from "../../lib/errors.js";
import { haversineKm, travelMinutes } from "../../lib/geo.js";
import { computeCartHash } from "../confirmations/cart-hash.js";
import { HIGH_VALUE_THRESHOLD, loadCart } from "../cart/cart.service.js";
import { getUserById } from "../users/users.service.js";
import { advanceUserOrders } from "../simulator/simulator.js";

const isUuid = (s: string) => z.uuid().safeParse(s).success;

/** Cart ko order ke liye check karta hai. Preview aur place dono yahi chalate hain. */
async function evaluateCart(exec: DbLike, userId: string) {
  const user = await getUserById(userId);
  const { restaurant, lines } = await loadCart(exec, userId);

  if (!restaurant || lines.length === 0) throw new AppError(400, "EMPTY_CART", "Cart is empty");
  if (!restaurant.isOpen) {
    throw new AppError(409, "RESTAURANT_CLOSED", `${restaurant.name} is closed and cannot take orders`);
  }
  if (!user.address || !user.city || user.lat == null || user.lng == null) {
    throw new AppError(400, "ADDRESS_REQUIRED", "Set delivery address and city on your profile first (PATCH /api/me)");
  }
  if (user.city !== restaurant.city) {
    throw new AppError(409, "OUT_OF_DELIVERY_AREA", `${restaurant.name} is in ${restaurant.city}, you are in ${user.city}`);
  }

  const profile = { diet: user.diet, allergens: user.allergens };
  const violations = lines.flatMap((l) => {
    const reasons = dishViolations(l.dish, profile);
    return reasons.length ? [{ dishId: l.dish.id, name: l.dish.name, reasons }] : [];
  });
  if (violations.length) {
    throw new AppError(
      422,
      "GUARDRAIL_VIOLATION",
      `Cart has items that violate your profile: ${violations.map((v) => v.name).join(", ")}`,
      violations,
    );
  }

  const total = lines.reduce((s, l) => s + l.lineTotal, 0);
  const prep = Math.max(...lines.map((l) => l.dish.prepMinutes));
  const travel = travelMinutes(haversineKm({ lat: user.lat, lng: user.lng }, restaurant));
  const cartHash = computeCartHash(
    restaurant.id,
    lines.map((l) => ({ dishId: l.dish.id, quantity: l.quantity, unitPrice: l.dish.price })),
    user.address,
  );

  return { user, restaurant, lines, total, etaMinutes: prep + travel, address: user.address, cartHash };
}

export async function previewOrder(userId: string) {
  const ev = await evaluateCart(db, userId);

  // Purane unused confirmations void karo, sirf latest preview valid rahega
  await db
    .update(orderConfirmations)
    .set({ usedAt: new Date() })
    .where(and(eq(orderConfirmations.userId, userId), isNull(orderConfirmations.usedAt)));

  const expiresAt = new Date(Date.now() + env.CONFIRMATION_TTL_SECONDS * 1000);
  const [conf] = await db
    .insert(orderConfirmations)
    .values({ userId, cartHash: ev.cartHash, total: ev.total, expiresAt })
    .returning();

  return {
    confirmationId: conf!.id,
    expiresAt: expiresAt.toISOString(),
    restaurant: { id: ev.restaurant.id, name: ev.restaurant.name },
    items: ev.lines.map((l) => ({
      dishId: l.dish.id,
      name: l.dish.name,
      quantity: l.quantity,
      unitPrice: l.dish.price,
      lineTotal: l.lineTotal,
    })),
    total: ev.total,
    etaMinutes: ev.etaMinutes,
    deliveryAddress: ev.address,
    budget: ev.user.defaultBudget,
    overBudget: ev.total > ev.user.defaultBudget,
    requiresHighValueAck: ev.total > HIGH_VALUE_THRESHOLD,
  };
}

async function orderDto(exec: DbLike, o: typeof orders.$inferSelect) {
  const items = await exec.select().from(orderItems).where(eq(orderItems.orderId, o.id));
  const [r] = await exec
    .select({ id: restaurants.id, name: restaurants.name })
    .from(restaurants)
    .where(eq(restaurants.id, o.restaurantId))
    .limit(1);
  const active = o.status !== "DELIVERED" && o.status !== "CANCELLED";
  const elapsedMin = (Date.now() - o.placedAt.getTime()) / 60000;
  return {
    id: o.id,
    status: o.status,
    restaurant: r ?? null,
    items: items.map((i) => ({
      dishId: i.dishId,
      name: i.name,
      quantity: i.quantity,
      unitPrice: i.unitPrice,
      lineTotal: i.unitPrice * i.quantity,
    })),
    total: o.total,
    deliveryAddress: o.deliveryAddress,
    etaMinutes: o.etaMinutes,
    etaRemainingMinutes: active ? Math.max(0, Math.ceil(o.etaMinutes - elapsedMin)) : 0,
    placedAt: o.placedAt.toISOString(),
    statusUpdatedAt: o.statusUpdatedAt.toISOString(),
  };
}

/**
 * place_order kabhi bhi valid, unexpired, unused confirmation id ke bina nahi chalta.
 * Claim ek atomic UPDATE hai, toh do parallel calls me se sirf ek jeetegi.
 * Koi bhi check fail ho toh transaction rollback => claim bhi wapas.
 */
export async function placeOrder(userId: string, confirmationId: string, acknowledgeHighValue: boolean) {
  return db.transaction(async (tx) => {
    const now = new Date();
    const claimed = await tx
      .update(orderConfirmations)
      .set({ usedAt: now })
      .where(
        and(
          eq(orderConfirmations.id, confirmationId),
          eq(orderConfirmations.userId, userId),
          isNull(orderConfirmations.usedAt),
          gt(orderConfirmations.expiresAt, now),
        ),
      )
      .returning();
    const conf = claimed[0];

    if (!conf) {
      const [existing] = await tx
        .select()
        .from(orderConfirmations)
        .where(and(eq(orderConfirmations.id, confirmationId), eq(orderConfirmations.userId, userId)))
        .limit(1);
      if (!existing) {
        throw new AppError(403, "INVALID_CONFIRMATION", "Unknown confirmation id. Call preview_order first.");
      }
      if (existing.usedAt) {
        throw new AppError(409, "CONFIRMATION_USED", "This confirmation was already used or replaced. Call preview_order again.");
      }
      throw new AppError(410, "CONFIRMATION_EXPIRED", "Confirmation expired. Call preview_order again.");
    }

    const ev = await evaluateCart(tx, userId); // closed / guardrail / address dobara check
    if (ev.cartHash !== conf.cartHash) {
      throw new AppError(409, "CART_CHANGED", "Cart changed after preview. Call preview_order again.");
    }
    if (ev.total > HIGH_VALUE_THRESHOLD && !acknowledgeHighValue) {
      throw new AppError(
        409,
        "HIGH_VALUE_CONFIRMATION_REQUIRED",
        `Order total Rs.${ev.total} is above Rs.${HIGH_VALUE_THRESHOLD}. Ask the user again and retry with acknowledgeHighValue=true.`,
        { total: ev.total },
      );
    }

    const [order] = await tx
      .insert(orders)
      .values({
        userId,
        restaurantId: ev.restaurant.id,
        total: ev.total,
        deliveryAddress: ev.address, // sirf profile se, kisi tool input se nahi
        etaMinutes: ev.etaMinutes,
      })
      .returning();
    await tx.insert(orderItems).values(
      ev.lines.map((l) => ({
        orderId: order!.id,
        dishId: l.dish.id,
        name: l.dish.name,
        unitPrice: l.dish.price,
        quantity: l.quantity,
      })),
    );

    const [cart] = await tx.select().from(carts).where(eq(carts.userId, userId)).limit(1);
    if (cart) {
      await tx.delete(cartItems).where(eq(cartItems.cartId, cart.id));
      await tx.update(carts).set({ restaurantId: null, updatedAt: new Date() }).where(eq(carts.id, cart.id));
    }
    // Close the shared link: late joiners can't add to an order that is already placed.
    await tx
      .update(groupCarts)
      .set({ status: "PLACED" })
      .where(
        and(
          eq(groupCarts.hostUserId, userId),
          eq(groupCarts.restaurantId, ev.restaurant.id),
          inArray(groupCarts.status, ["OPEN", "LOCKED"]),
        ),
      );
    return orderDto(tx, order!);
  });
}

async function findOwnOrder(userId: string, orderId: string) {
  await advanceUserOrders(userId);
  if (!isUuid(orderId)) throw notFoundError("Order not found");
  const [o] = await db
    .select()
    .from(orders)
    .where(and(eq(orders.id, orderId), eq(orders.userId, userId)))
    .limit(1);
  if (!o) throw notFoundError("Order not found"); // dusre user ka order bhi 404 (isolation)
  return o;
}

export async function trackOrder(userId: string, orderId: string) {
  return orderDto(db, await findOwnOrder(userId, orderId));
}

export async function listOrders(userId: string, limit = 20) {
  await advanceUserOrders(userId);
  const rows = await db
    .select()
    .from(orders)
    .where(eq(orders.userId, userId))
    .orderBy(desc(orders.placedAt))
    .limit(limit);
  return Promise.all(rows.map((o) => orderDto(db, o)));
}

export async function cancelOrder(userId: string, orderId: string) {
  const existing = await findOwnOrder(userId, orderId);
  const [updated] = await db
    .update(orders)
    .set({ status: "CANCELLED", statusUpdatedAt: new Date() })
    .where(and(eq(orders.id, existing.id), eq(orders.userId, userId), inArray(orders.status, ["PLACED", "ACCEPTED"])))
    .returning();
  if (!updated) {
    const current = await findOwnOrder(userId, orderId);
    throw new AppError(409, "CANNOT_CANCEL", `Order is ${current.status} and can no longer be cancelled`, {
      status: current.status,
    });
  }
  return orderDto(db, updated);
}