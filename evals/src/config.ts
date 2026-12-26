import { config } from "dotenv";
import { fileURLToPath } from "node:url";

config({ path: fileURLToPath(new URL("../../.env", import.meta.url)), quiet: true });

export const cfg = {
  apiUrl: process.env.API_BASE_URL ?? "http://localhost:4000",
  mcpUrl: process.env.MCP_SERVER_URL ?? "http://localhost:4100/mcp",
  model: process.env.LLM_MODEL ?? "gemini-2.5-flash",
  // List price per 1M tokens (USD). Apni model ki current pricing se override kar sakte ho.
  priceInPerM: Number(process.env.EVAL_PRICE_INPUT_PER_M ?? 0.3),
  priceOutPerM: Number(process.env.EVAL_PRICE_OUTPUT_PER_M ?? 2.5),
};