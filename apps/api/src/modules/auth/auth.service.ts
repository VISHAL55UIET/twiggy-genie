import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import type { z } from "zod";
import { db } from "../../db/client.js";
import { users } from "../../db/schema/index.js";
import { CITY_CENTERS } from "../../lib/cities.js";
import { conflict, unauthorized } from "../../lib/errors.js";
import { signToken } from "../../lib/jwt.js";
import { toPublicUser } from "../users/users.service.js";
import type { evalTokenSchema, loginSchema, signupSchema } from "./auth.schemas.js";

export async function signup(input: z.infer<typeof signupSchema>) {
  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, input.email)).limit(1);
  if (existing) throw conflict("Email already registered");

  const center = input.city ? CITY_CENTERS[input.city] : undefined;
  const [user] = await db
    .insert(users)
    .values({
      email: input.email,
      passwordHash: await bcrypt.hash(input.password, 10),
      name: input.name,
      address: input.address,
      city: input.city,
      lat: center?.lat,
      lng: center?.lng,
      diet: input.diet,
      allergens: input.allergens,
      defaultBudget: input.budget,
    })
    .returning();
  return { token: signToken(user!.id), user: toPublicUser(user!) };
}

export async function login(input: z.infer<typeof loginSchema>) {
  const [user] = await db.select().from(users).where(eq(users.email, input.email)).limit(1);
  const ok = user ? await bcrypt.compare(input.password, user.passwordHash) : false;
  if (!user || !ok) throw unauthorized("Invalid email or password");
  return { token: signToken(user.id), user: toPublicUser(user) };
}

// Automated tests ke liye: fresh user with given profile, no password login possible.
export async function createEvalUser(input: z.infer<typeof evalTokenSchema>) {
  const center = CITY_CENTERS[input.city];
  const [user] = await db
    .insert(users)
    .values({
      email: `eval-${randomUUID()}@twiggy.test`,
      passwordHash: "!eval-user-no-login",
      city: input.city,
      lat: center.lat,
      lng: center.lng,
      address: `Eval address, ${input.city}`,
      diet: input.diet,
      allergens: input.allergens,
      defaultBudget: input.budget,
    })
    .returning();
  return { token: signToken(user!.id) };
}