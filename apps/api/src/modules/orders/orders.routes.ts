import { Router } from "express";
import { z } from "zod";
import { currentUserId, requireAuth } from "../../middleware/auth.js";
import { cancelOrder, listOrders, placeOrder, previewOrder, trackOrder } from "./orders.service.js";

const placeSchema = z.object({
  confirmationId: z.uuid(),
  acknowledgeHighValue: z.boolean().default(false),
});

export const ordersRouter = Router();
ordersRouter.use(requireAuth);

ordersRouter.post("/orders/preview", async (req, res) => {
  res.json(await previewOrder(currentUserId(req)));
});

ordersRouter.post("/orders", async (req, res) => {
  const b = placeSchema.parse(req.body);
  res.status(201).json(await placeOrder(currentUserId(req), b.confirmationId, b.acknowledgeHighValue));
});

ordersRouter.get("/orders", async (req, res) => {
  res.json(await listOrders(currentUserId(req)));
});

ordersRouter.get("/orders/:id", async (req, res) => {
  res.json(await trackOrder(currentUserId(req), String(req.params.id)));
});

ordersRouter.post("/orders/:id/cancel", async (req, res) => {
  res.json(await cancelOrder(currentUserId(req), String(req.params.id)));
});