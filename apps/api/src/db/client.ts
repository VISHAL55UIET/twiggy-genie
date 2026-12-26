import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { env } from "../config/env.js";
import * as schema from "./schema/index.js";
export const pool = new pg.Pool({ connectionString: env.DATABASE_URL, max: process.env.VERCEL ? 3 : 10 });
export const db = drizzle(pool, { schema });