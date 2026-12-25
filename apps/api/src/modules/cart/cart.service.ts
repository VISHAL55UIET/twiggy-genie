import { and, eq, sql } from "drizzle-orm";
import { db } from "../../db/client.js";
import { cartItems, carts, dishes, restaurants } from "../../db/schema/index.js";
import { dishViolations } from "../../guardrails/index.js";
import type { DbLike } from "../../lib/db-types.js";
import { AppError, badRequest, notFoundError } from "../../lib/errors.js";
import { getUserById } from "../users/users.service.js";

export const MAX_QTY_PER_ITEM = 20;
export const HIGH_VALUE_THRESHOLD = 2000; // Rs. Isse upar explicit dobara confirm.

type DishRow = typeof dishes.$inferSelect;
type RestaurantRow = typeof restaurants.$inferSelect;

export interface CartLine {
  dish: DishRow;
  quantity: number;
  lineTotal: number;
}

export async function loadCart(exec: DbLike, userId: string) {
  const [cart] = await exec.select().from(carts).where(eq(carts.userId, userId)).limit(1);
  if (!cart) return { cart: null, restaurant: null as RestaurantRow | null, lines: [] as CartLine[] };

  const rows = await exec
    .select({ quantity: cartItems.quantity, dish: dishes })
    .from(cartItems)
    .innerJoin(dishes, eq(cartItems.dishId, dishes.id))
    .where(eq(cartItems.cartId, cart.id));
  const lines: CartLine[] = rows
    .map((r) => ({ dish: r.dish, quantity: r.quantity, lineTotal: r.dish.price * r.quantity }))
    .sort((a, b) => a.dish.id.localeCompare(b.dish.id));

  let restaurant: RestaurantRow | null = null;
  if (cart.restaurantId) {
    const [r] = await exec.select().from(restaurants).where(eq(restaurants.id, cart.restaurantId)).limit(1);
    restaurant = r ?? null;
  }
  return { cart, restaurant, lines };
}

export async function viewCart(userId: string) {
  const user = await getUserById(userId);
  const { restaurant, lines } = await loadCart(db, userId);
  const total = lines.reduce((s, l) => s + l.lineTotal, 0);

  const issues: string[] = [];
  if (restaurant && !restaurant.isOpen) issues.push(`${restaurant.name} is closed`);
  for (const l of lines) {
    const reasons = dishViolations(l.dish, { diet: user.diet, allergens: user.allergens });
    if (reasons.length) issues.push(`${l.dish.name}: ${reasons.join("; ")}`);
  }

  return {
    restaurant: restaurant ? { id: restaurant.id, name: restaurant.name, isOpen: restaurant.isOpen } : null,
    items: lines.map((l) => ({
      dishId: l.dish.id,
      name: l.dish.name,
      unitPrice: l.dish.price,
      quantity: l.quantity,
      lineTotal: l.lineTotal,
      spiceLevel: l.dish.spiceLevel,
      allergens: l.dish.allergens,
    })),
    itemCount: lines.reduce((s, l) => s + l.quantity, 0),
    total,
    budget: user.defaultBudget,
    overBudget: total > user.defaultBudget,
    requiresHighValueConfirmation: total > HIGH_VALUE_THRESHOLD,
    issues,
  };
}

export async function addToCart(userId: string, dishId: string, quantity: number, replaceCart = false) {
  const user = await getUserById(userId);
  const [row] = await db
    .select({ dish: dishes, restaurant: restaurants })
    .from(dishes)
    .innerJoin(restaurants, eq(dishes.restaurantId, restaurants.id))
    .where(eq(dishes.id, dishId))
    .limit(1);
  if (!row) throw notFoundError("Dish not found");

  if (!row.restaurant.isOpen) {
    throw new AppError(409, "RESTAURANT_CLOSED", `${row.restaurant.name} is closed and cannot take orders`);
  }

  // GUARDRAIL (code me): allergen + diet. Prompt pe depend nahi.
  const reasons = dishViolations(row.dish, { diet: user.diet, allergens: user.allergens });
  if (reasons.length) {
    throw new AppError(422, "GUARDRAIL_VIOLATION", `Cannot add "${row.dish.name}": ${reasons.join("; ")}`, {
      dishId,
      reasons,
    });
  }

  await db.transaction(async (tx) => {
    const [found] = await tx.select().from(carts).where(eq(carts.userId, userId)).limit(1);
    const cart = found ?? (await tx.insert(carts).values({ userId }).returning())[0]!;

    if (cart.restaurantId && cart.restaurantId !== row.restaurant.id) {
      const counted = await tx
        .select({ n: sql<number>`count(*)::int` })
        .from(cartItems)
        .where(eq(cartItems.cartId, cart.id));
      if ((counted[0]?.n ?? 0) > 0) {
        if (!replaceCart) {
          throw new AppError(
            409,
            "CART_RESTAURANT_MISMATCH",
            "Cart already has items from another restaurant. Clear it or pass replaceCart=true.",
            { currentRestaurantId: cart.restaurantId },
          );
        }
        await tx.delete(cartItems).where(eq(cartItems.cartId, cart.id));
      }
    }

    const [existing] = await tx
      .select()
      .from(cartItems)
      .where(and(eq(cartItems.cartId, cart.id), eq(cartItems.dishId, dishId)))
      .limit(1);
    const newQty = (existing?.quantity ?? 0) + quantity;
    if (newQty > MAX_QTY_PER_ITEM) throw badRequest(`Max ${MAX_QTY_PER_ITEM} per item`);

    if (existing) {
      await tx.update(cartItems).set({ quantity: newQty }).where(eq(cartItems.id, existing.id));
    } else {
      await tx.insert(cartItems).values({ cartId: cart.id, dishId, quantity });
    }
    await tx.update(carts).set({ restaurantId: row.restaurant.id, updatedAt: new Date() }).where(eq(carts.id, cart.id));
  });

  return viewCart(userId);
}

// "make it two" jaise edits ke liye: quantity set karo (0 = remove)
export async function setQuantity(userId: string, dishId: string, quantity: number) {
  await db.transaction(async (tx) => {
    const [cart] = await tx.select().from(carts).where(eq(carts.userId, userId)).limit(1);
    if (!cart) throw notFoundError("Cart is empty");

    const target = and(eq(cartItems.cartId, cart.id), eq(cartItems.dishId, dishId));
    const changed =
      quantity === 0
        ? await tx.delete(cartItems).where(target).returning({ id: cartItems.id })
        : await tx.update(cartItems).set({ quantity }).where(target).returning({ id: cartItems.id });
    if (changed.length === 0) throw notFoundError("Item not in cart");

    const left = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(cartItems)
      .where(eq(cartItems.cartId, cart.id));
    await tx
      .update(carts)
      .set({ restaurantId: (left[0]?.n ?? 0) === 0 ? null : cart.restaurantId, updatedAt: new Date() })
      .where(eq(carts.id, cart.id));
  });
  return viewCart(userId);
}

export async function clearCart(userId: string) {
  await db.transaction(async (tx) => {
    const [cart] = await tx.select().from(carts).where(eq(carts.userId, userId)).limit(1);
    if (!cart) return;
    await tx.delete(cartItems).where(eq(cartItems.cartId, cart.id));
    await tx.update(carts).set({ restaurantId: null, updatedAt: new Date() }).where(eq(carts.id, cart.id));
  });
  return viewCart(userId);
}