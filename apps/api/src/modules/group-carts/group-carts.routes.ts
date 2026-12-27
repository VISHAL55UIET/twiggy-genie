import { Router } from "express";
import { z } from "zod";
import { currentUserId, requireAuth } from "../../middleware/auth.js";
import {
  addGroupItem,
  createGroup,
  getGroupView,
  importToHostCart,
  removeGroupItem,
} from "./group-carts.service.js";

export const groupCartsRouter = Router();

const displayName = z
  .string()
  .trim()
  .min(1, "Please enter your name")
  .max(30)
  .transform((s) => s.replace(/\s+/g, " "));

const friendProfile = z.object({
  diet: z.enum(["veg", "eggetarian", "jain", "nonveg"]),
  allergens: z.array(z.string().trim().toLowerCase().min(1).max(30)).max(10).default([]),
});

const createBody = z.object({ restaurantId: z.string().trim().min(1).max(64).optional() });
const addBody = z.object({
  dishId: z.string().trim().min(1).max(64),
  quantity: z.number().int().min(1).max(10).default(1),
  name: displayName,
  profile: friendProfile.optional(),
});
const removeQuery = z.object({ name: displayName });
const importBody = z.object({ replaceCart: z.boolean().default(false) });
groupCartsRouter.post("/", requireAuth, async (req, res) => {
  const { restaurantId } = createBody.parse(req.body ?? {});
  res.status(201).json(await createGroup(currentUserId(req), restaurantId));
});
groupCartsRouter.get("/:token", async (req, res) => {
  res.json(await getGroupView(req.params.token));
});

groupCartsRouter.post("/:token/items", async (req, res) => {
  const body = addBody.parse(req.body ?? {});
  res.status(201).json(await addGroupItem(req.params.token, body));
});

groupCartsRouter.delete("/:token/items/:itemId", async (req, res) => {
  const { name } = removeQuery.parse(req.query);
  res.json(await removeGroupItem(req.params.token, req.params.itemId, name));
});


groupCartsRouter.post("/:token/import", requireAuth, async (req, res) => {
  const { replaceCart } = importBody.parse(req.body ?? {});
    res.json(await importToHostCart(currentUserId(req), String(req.params.token), replaceCart));
});