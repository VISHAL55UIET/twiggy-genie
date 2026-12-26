import { randomBytes } from "node:crypto";
import { Router } from "express";
import { and, eq } from "drizzle-orm";
import { db } from "../../db/client.js";
import { carts, cartItems, dishes, groupCarts, restaurants } from "../../db/schema/index.js";
import { currentUserId, requireAuth } from "../../middleware/auth.js";

export const groupCartsRouter = Router();
groupCartsRouter.post("/", requireAuth, async (req, res) => {
  const userId = currentUserId(req);
  const { restaurantId } = req.body as { restaurantId?: string };
  if (!restaurantId) return res.status(400).json({ error: "restaurantId is required" });

  const [restaurant] = await db.select().from(restaurants).where(eq(restaurants.id, restaurantId));
  if (!restaurant) return res.status(404).json({ error: "Restaurant not found" });
  if (!restaurant.isOpen) return res.status(400).json({ error: "Restaurant is closed" });

  const inviteToken = randomBytes(12).toString("base64url");
  const expiresAt = new Date(Date.now() + 2 * 60 * 60 * 1000);

  const [created] = await db
    .insert(groupCarts)
    .values({ hostUserId: userId, restaurantId, inviteToken, expiresAt })
    .returning();

  if (!created) {
    return res.status(500).json({ error: "Failed to create group cart" });
  }

  return res.status(201).json({
    ...created,
    sharePath: `/group/${created.inviteToken}`,
  });
});
groupCartsRouter.get("/:token", async (req, res) => {
  const [group] = await db.select().from(groupCarts).where(eq(groupCarts.inviteToken, req.params.token));
  if (!group) return res.status(404).json({ error: "Group cart not found" });
  if (group.expiresAt < new Date()) return res.status(410).json({ error: "Group link expired" });

  const [restaurant] = await db.select().from(restaurants).where(eq(restaurants.id, group.restaurantId));
  const menu = await db.select().from(dishes).where(eq(dishes.restaurantId, group.restaurantId));

  const items = await db
    .select({
      id: cartItems.id,
      dishId: cartItems.dishId,
      quantity: cartItems.quantity,
      addedByName: cartItems.addedByName,
      dishName: dishes.name,
      price: dishes.price,
    })
    .from(cartItems)
    .innerJoin(dishes, eq(cartItems.dishId, dishes.id))
    .where(eq(cartItems.groupCartId, group.id));

  const byPerson: Record<string, { subtotal: number; items: typeof items }> = {};
  let total = 0;

  for (const item of items) {
    const person = item.addedByName || "Host";
    const lineTotal = Number(item.price) * item.quantity;
    total += lineTotal;
    if (!byPerson[person]) byPerson[person] = { subtotal: 0, items: [] };
    byPerson[person].subtotal += lineTotal;
    byPerson[person].items.push(item);
  }

  return res.json({ group, restaurant, menu, items, byPerson, total });
});

// 3. Friend adds item using display name (no full signup)
groupCartsRouter.post("/:token/items", async (req, res) => {
  const { dishId, quantity = 1, addedByName } = req.body as {
    dishId?: string;
    quantity?: number;
    addedByName?: string;
  };
  const name = addedByName?.trim();
  if (!name) return res.status(400).json({ error: "Display name is required" });
  if (!dishId || quantity < 1) return res.status(400).json({ error: "Invalid dish or quantity" });

  const [group] = await db.select().from(groupCarts).where(eq(groupCarts.inviteToken, req.params.token));
  if (!group || group.status !== "OPEN") return res.status(400).json({ error: "Group cart is not open" });
  if (group.expiresAt < new Date()) return res.status(410).json({ error: "Group link expired" });

  const [restaurant] = await db.select().from(restaurants).where(eq(restaurants.id, group.restaurantId));
  if (!restaurant?.isOpen) return res.status(400).json({ error: "Restaurant is closed" });

  const [dish] = await db
    .select()
    .from(dishes)
    .where(and(eq(dishes.id, dishId), eq(dishes.restaurantId, group.restaurantId)));
  if (!dish) return res.status(404).json({ error: "Dish not found for this restaurant" });

  let [hostCart] = await db.select().from(carts).where(eq(carts.userId, group.hostUserId));
  if (!hostCart) {
    [hostCart] = await db
      .insert(carts)
      .values({ userId: group.hostUserId, restaurantId: group.restaurantId })
      .returning();
  }

  if (!hostCart) {
    return res.status(500).json({ error: "Failed to initialize host cart" });
  }

  const [added] = await db
    .insert(cartItems)
    .values({
      cartId: hostCart.id,
      groupCartId: group.id,
      dishId,
      quantity,
      addedByName: name,
    })
    .returning();

  if (!added) {
    return res.status(500).json({ error: "Failed to add item to group cart" });
  }

  return res.status(201).json(added);
});