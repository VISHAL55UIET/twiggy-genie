import { config } from "dotenv";
import { z } from "zod";

config({ path: "../../.env" }); // cwd apps/api hota hai, toh root ki .env

const schema = z.object({
      ENABLE_EVAL_TOKEN: z
    .string()
    .default("true")
    .transform((v) => v === "true"),
  SIMULATOR_ENABLED: z.string().default("true").transform((v) => v === "true"),
  SIMULATOR_STEP_SECONDS: z.coerce.number().default(30),
  DATABASE_URL: z.string().url(),
  API_PORT: z.coerce.number().default(4000),
  JWT_SECRET: z.string().min(16),
  JWT_EXPIRES_IN: z.string().default("7d"),
  CONFIRMATION_TTL_SECONDS: z.coerce.number().default(300),
});

export const env = schema.parse(process.env);