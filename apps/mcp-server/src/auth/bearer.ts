import { api } from "../client/api-client.js";

const verified = new Map<string, number>();
const TTL_MS = 30_000;

/** Token valid hai ya nahi, API se poochho (GET /api/me). 30s cache. Invalid => ApiError(401). */
export async function verifyBearer(token: string): Promise<void> {
  const exp = verified.get(token);
  if (exp && exp > Date.now()) return;
  await api(token, "GET", "/me");
  if (verified.size > 1000) verified.clear();
  verified.set(token, Date.now() + TTL_MS);
}