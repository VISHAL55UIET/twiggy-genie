import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import express, { type Response } from "express";
import { verifyBearer } from "./auth/bearer.js";
import { ApiError } from "./client/api-client.js";
import { logger } from "./logger.js";
import { createMcpServer } from "./server.js";

const rpcError = (res: Response, status: number, code: number, message: string) =>
  res.status(status).json({ jsonrpc: "2.0", error: { code, message }, id: null });

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "1mb" }));

  app.get("/health", (_req, res) => res.json({ status: "ok" }));

  // Stateless Streamable HTTP: har request apne bearer token se naya server + transport banati hai.
  app.post("/mcp", async (req, res) => {
    const header = req.headers.authorization;
    if (!header?.startsWith("Bearer ")) {
      res.set("WWW-Authenticate", 'Bearer realm="twiggy"');
      return rpcError(res, 401, -32001, "Missing bearer token");
    }
    const token = header.slice(7);

    try {
      await verifyBearer(token);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        res.set("WWW-Authenticate", 'Bearer realm="twiggy", error="invalid_token"');
        return rpcError(res, 401, -32001, "Invalid or expired token");
      }
      logger.error({ err }, "auth backend unreachable");
      return rpcError(res, 502, -32002, "Auth backend unavailable");
    }

    const server = createMcpServer(token);
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    res.on("close", () => {
      void transport.close();
      void server.close();
    });

    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (err) {
      logger.error({ err }, "mcp request failed");
      if (!res.headersSent) rpcError(res, 500, -32603, "Internal server error");
    }
  });

  const methodNotAllowed = (_req: express.Request, res: Response) =>
    rpcError(res.set("Allow", "POST"), 405, -32000, "Method not allowed (stateless server, use POST)");
  app.get("/mcp", methodNotAllowed);
  app.delete("/mcp", methodNotAllowed);

  return app;
}