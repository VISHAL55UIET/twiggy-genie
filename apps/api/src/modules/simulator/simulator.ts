import { and, eq, lt } from "drizzle-orm";
import { env } from "../../config/env.js";
import { db } from "../../db/client.js";
import { orders } from "../../db/schema/index.js";
import { logger } from "../../lib/logger.js";

type Status = typeof orders.$inferSelect.status;

const FLOW: ReadonlyArray<readonly [Status, Status]> = [
  ["PLACED", "ACCEPTED"],
  ["ACCEPTED", "PREPARING"],
  ["PREPARING", "OUT_FOR_DELIVERY"],
  ["OUT_FOR_DELIVERY", "DELIVERED"],
];

/** Har order ek tick me max ek step aage badhta hai (statusUpdatedAt reset hota hai). */
export async function tick(stepMs: number) {
  const cutoff = new Date(Date.now() - stepMs);
  for (const [from, to] of FLOW) {
    await db
      .update(orders)
      .set({ status: to, statusUpdatedAt: new Date() })
      .where(and(eq(orders.status, from), lt(orders.statusUpdatedAt, cutoff)));
  }
}

export function startSimulator() {
  if (!env.SIMULATOR_ENABLED) return;
  const stepMs = env.SIMULATOR_STEP_SECONDS * 1000;
  const timer = setInterval(() => {
    tick(stepMs).catch((err) => logger.error({ err }, "simulator tick failed"));
  }, 2000);
  timer.unref();
  logger.info(`Order simulator on (step ${env.SIMULATOR_STEP_SECONDS}s)`);
}