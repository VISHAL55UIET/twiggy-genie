import { config } from "dotenv";
import { fileURLToPath } from "node:url";

config({ path: fileURLToPath(new URL("../../.env", import.meta.url)), quiet: true });

/** @type {import('next').NextConfig} */
export default {
  reactStrictMode: true,
  transpilePackages: ["@twiggy/agent"],
  async rewrites() {
    const api = process.env.API_BASE_URL;
    const mcp = process.env.MCP_SERVER_URL;
    return [
      api && { source: "/api/eval/:path*", destination: `${api}/api/eval/:path*` },
      api && { source: "/api/group-public/:path*", destination: `${api}/api/group-carts/:path*` },
      mcp && { source: "/mcp", destination: mcp },
    ].filter(Boolean);
  },
};