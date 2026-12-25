import { Router } from "express";
import { z } from "zod";
import { currentUserId, requireAuth } from "../../middleware/auth.js";
import { getMenu, searchRestaurants } from "./restaurants.service.js";

const boolQ = z.enum(["true", "false"]).transform((v) => v === "true");

export const searchQuerySchema = z.object({
  city: z.string().optional(),
  cuisine: z.string().optional(),
  q: z.string().max(100).optional(),
  veg: boolQ.optional(),
  maxPrice: z.coerce.number().int().positive().optional(),
  minRating: z.coerce.number().min(0).max(5).optional(),
  maxEta: z.coerce.number().int().positive().optional(),
  minSpice: z.coerce.number().int().min(0).max(5).optional(),
  maxSpice: z.coerce.number().int().min(0).max(5).optional(),
  includeClosed: boolQ.optional(),
  sortBy: z.enum(["rating", "eta", "price"]).default("rating"),
  limit: z.coerce.number().int().min(1).max(25).default(10),
});

const menuQuerySchema = z.object({ includeBlocked: boolQ.optional() });

export const restaurantsRouter = Router();
restaurantsRouter.use(requireAuth);

restaurantsRouter.get("/restaurants", async (req, res) => {
  res.json(await searchRestaurants(currentUserId(req), searchQuerySchema.parse(req.query)));
});

restaurantsRouter.get("/restaurants/:id/menu", async (req, res) => {
  const { includeBlocked } = menuQuerySchema.parse(req.query);
  res.json(await getMenu(currentUserId(req), String(req.params.id), includeBlocked ?? false));
});