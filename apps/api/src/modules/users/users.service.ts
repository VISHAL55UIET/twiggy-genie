import { eq } from "drizzle-orm";
import { db } from "../../db/client.js";
import { users } from "../../db/schema/index.js";
import { notFoundError } from "../../lib/errors.js";

type UserRow = typeof users.$inferSelect;

export function toPublicUser(u: UserRow) {
  const { passwordHash: _omit, ...rest } = u;
  return rest;
}

export async function getUserById(id: string) {
  const [u] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  if (!u) throw notFoundError("User not found");
  return u;
}

export async function updateProfile(id: string, patch: Partial<typeof users.$inferInsert>) {
  const [u] = await db.update(users).set(patch).where(eq(users.id, id)).returning();
  if (!u) throw notFoundError("User not found");
  return u;
}