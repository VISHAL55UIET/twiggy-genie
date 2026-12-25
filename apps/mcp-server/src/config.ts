import { config } from "dotenv";
import { z } from "zod";

config({ path: "../../.env" });

const schema = z.object({
  MCP_PORT: z.coerce.number().default(4100),
  API_BASE_URL: z.string().url().default("http://localhost:4000"),
});

export const env = schema.parse(process.env);