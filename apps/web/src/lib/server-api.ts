import { cookies } from "next/headers";

export const TOKEN_COOKIE = "twiggy_token";
const API_BASE = process.env.API_BASE_URL ?? "http://localhost:4000";

export interface Me {
  id: string;
  email: string;
  name: string | null;
  city: string | null;
  address: string | null;
  diet: string;
  allergens: string[];
  defaultBudget: number;
}

export async function getToken(): Promise<string | undefined> {
  return (await cookies()).get(TOKEN_COOKIE)?.value;
}

export function apiFetch(path: string, token: string | undefined, init: RequestInit = {}) {
  return fetch(`${API_BASE}/api${path}`, {
    ...init,
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...init.headers,
    },
    cache: "no-store",
  });
}

export async function fetchMe(token: string): Promise<Me | null> {
  try {
    const res = await apiFetch("/me", token);
    return res.ok ? ((await res.json()) as Me) : null;
  } catch {
    return null;
  }
}

/** login/signup ko API pe forward karta hai aur JWT ko httpOnly cookie me rakhta hai (browser JS ko token nahi dikhta). */
export async function proxyAuth(endpoint: "login" | "signup", req: Request) {
  const body = await req.json().catch(() => null);
  const res = await apiFetch(`/auth/${endpoint}`, undefined, { method: "POST", body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) return Response.json(json, { status: res.status });

  (await cookies()).set(TOKEN_COOKIE, json.token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
  return Response.json({ ok: true });
}