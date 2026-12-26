import { createApp } from "./app.js";
import { env } from "./config.js";
import { logger } from "./logger.js";

createApp().listen(env.MCP_PORT, () => logger.info(`Twiggy MCP server on :${env.MCP_PORT}/mcp`));