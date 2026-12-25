import { Router } from "express";
import { z } from "zod";
import { currentUserId, requireAuth } from "../../middleware/auth.js";
import { addToCart, clearCart, MAX_QTY_PER_ITEM, setQuantity, viewCart } from "./cart.service.js";

const addSchema = z.object({
  dishId: z.string().min(1),
  quantity: z.number().int().min(1).max(MAX_QTY_PER_ITEM).default(1),
  replaceCart: z.boolean().default(false),
});
const qtySchema = z.object({ quantity: z.number().int().min(0).max(MAX_QTY_PER_ITEM) });

export const cartRouter = Router();
cartRouter.use(requireAuth);

cartRouter.get("/cart", async (req, res) => {
  res.json(await viewCart(currentUserId(req)));
});

cartRouter.post("/cart/items", async (req, res) => {
  const b = addSchema.parse(req.body);
  res.status(201).json(await addToCart(currentUserId(req), b.dishId, b.quantity, b.replaceCart));
});

cartRouter.patch("/cart/items/:dishId", async (req, res) => {
  const { quantity } = qtySchema.parse(req.body);
  res.json(await setQuantity(currentUserId(req), String(req.params.dishId), quantity));
});

cartRouter.delete("/cart/items/:dishId", async (req, res) => {
  res.json(await setQuantity(currentUserId(req), String(req.params.dishId), 0));
});

cartRouter.delete("/cart", async (req, res) => {
  res.json(await clearCart(currentUserId(req)));
});