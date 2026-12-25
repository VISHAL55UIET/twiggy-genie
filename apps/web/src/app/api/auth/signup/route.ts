import { proxyAuth } from "@/lib/server-api";

export const POST = (req: Request) => proxyAuth("signup", req);