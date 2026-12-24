import { Router } from "express";
import { z } from "zod";
import { CITY_CENTERS, resolveCity } from "../../lib/cities.js";
import { currentUserId, requireAuth } from "../../middleware/auth.js";
import { dietSchema } from "../auth/auth.schemas.js";
import { getUserById, toPublicUser, updateProfile } from "./users.service.js";

const patchSchema = z.object({
  name: z.string().max(100).optional(),
  address: z.string().max(300).optional(),
  city: z.string().refine((c) => !!resolveCity(c), "Unknown city").optional(),
  diet: dietSchema.optional(),
  allergens: z.array(z.string().trim().toLowerCase().min(1)).max(20).optional(),
  defaultBudget: z.number().int().positive().max(100000).optional(),
});

export const usersRouter = Router();
usersRouter.use(requireAuth);

usersRouter.get("/me", async (req, res) => {
  res.json(toPublicUser(await getUserById(currentUserId(req))));
});

usersRouter.patch("/me", async (req, res) => {
  const { city, ...rest } = patchSchema.parse(req.body);
  const patch: Parameters<typeof updateProfile>[1] = { ...rest };
  if (city) {
    const canonical = resolveCity(city)!;
    patch.city = canonical;
    patch.lat = CITY_CENTERS[canonical].lat;
    patch.lng = CITY_CENTERS[canonical].lng;
  }
  res.json(toPublicUser(await updateProfile(currentUserId(req), patch)));
});