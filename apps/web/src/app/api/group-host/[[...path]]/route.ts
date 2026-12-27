import { NextResponse, type NextRequest } from "next/server";
import { getToken } from "@/lib/server-api";

const API = (
  process.env.API_BASE_URL ?? (process.env.NODE_ENV === "production" ? "" : "http://localhost:4000")
).replace(/\/$/, "");

// Host-only calls (create group, import to cart). The browser only has a cookie,
// so this adds the bearer token server-side and forwards to the API.
async function proxy(req: NextRequest, ctx: { params: Promise<{ path?: string[] }> }) {
  if (!API) {
    return NextResponse.json(
      { error: { code: "MISCONFIGURED", message: "API_BASE_URL is not set on the server" } },
      { status: 500 },
    );
  }

  const token = await getToken();
  if (!token) {
    return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Please log in again" } }, { status: 401 });
  }

  const { path = [] } = await ctx.params;
  const suffix = path.length ? `/${path.map(encodeURIComponent).join("/")}` : "";
  const hasBody = req.method !== "GET" && req.method !== "HEAD";
  const text = hasBody ? await req.text() : "";

  const upstream = await fetch(`${API}/api/group-carts${suffix}${req.nextUrl.search}`, {
    method: req.method,
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: text || undefined,
    cache: "no-store",
  });

  return new NextResponse(await upstream.text(), {
    status: upstream.status,
    headers: { "content-type": upstream.headers.get("content-type") ?? "application/json" },
  });
}

export { proxy as GET, proxy as POST, proxy as DELETE };