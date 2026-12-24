import { z } from "zod";
import { resolveCity } from "../../lib/cities.js";

export const dietSchema = z.enum(["veg", "jain", "eggetarian", "nonveg"]);

const allergensSchema = z.array(z.string().trim().toLowerCase().min(1)).max(20).default([]);
const citySchema = z
  .string()
  .refine((c) => !!resolveCity(c), "Unknown city")
  .transform((c) => resolveCity(c)!);

export const signupSchema = z.object({
  email: z.email().transform((e) => e.toLowerCase()),
  password: z.string().min(8).max(72),
  name: z.string().max(100).optional(),
  address: z.string().max(300).optional(),
  city: citySchema.optional(),
  diet: dietSchema.default("nonveg"),
  allergens: allergensSchema,
  budget: z.number().int().positive().max(100000).default(500),
});

export const loginSchema = z.object({
  email: z.email().transform((e) => e.toLowerCase()),
  password: z.string().min(1),
});

export const evalTokenSchema = z.object({
  diet: dietSchema,
  allergens: allergensSchema,
  city: citySchema,
  budget: z.number().int().positive().max(100000).default(500),
});