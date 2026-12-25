import { apiFetch, getToken } from "@/lib/server-api";

export async function GET() {
  const token = await getToken();
  if (!token) return Response.json({ error: { code: "UNAUTHORIZED" } }, { status: 401 });
  const res = await apiFetch("/cart", token);
  return Response.json(await res.json(), { status: res.status });
}