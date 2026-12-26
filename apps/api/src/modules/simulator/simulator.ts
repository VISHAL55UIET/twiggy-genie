import { and, eq, inArray, lt } from "drizzle-orm";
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

const ORDER: Status[] = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
];

function getStepMs() {
  const sec = Number(env.SIMULATOR_STEP_SECONDS);
  return Math.max(15, Number.isFinite(sec) && sec > 0 ? sec : 20) * 1000;
}

export async function tick(stepMs = getStepMs()) {
  const now = new Date();
  const cutoff = new Date(now.getTime() - stepMs);
  for (const [from, to] of FLOW) {
    await db
      .update(orders)
      .set({ status: to, statusUpdatedAt: now })
      .where(and(eq(orders.status, from), lt(orders.statusUpdatedAt, cutoff)));
  }
}

export function startSimulator() {
  if (!env.SIMULATOR_ENABLED) return;
  const stepMs = getStepMs();
  const timer = setInterval(() => {
    tick(stepMs).catch((err) => logger.error({ err }, "simulator tick failed"));
  }, 2000);
  timer.unref();
  logger.info(`Order simulator on (step ${stepMs / 1000}s)`);
}

export async function advanceUserOrders(userId: string, now = Date.now()) {
  const stepMs = getStepMs();
  const active = await db
    .select()
    .from(orders)
    .where(
      and(
        eq(orders.userId, userId),
        inArray(orders.status, ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY"]),
      ),
    );

  for (const o of active) {
    const elapsed = now - o.statusUpdatedAt.getTime();
    if (elapsed < stepMs) continue;

    const from = ORDER.indexOf(o.status);
    if (from === -1 || from >= ORDER.length - 1) continue;

    const to = from + 1;
    await db
      .update(orders)
      .set({
        status: ORDER[to]!,
        statusUpdatedAt: new Date(now),
      })
      .where(and(eq(orders.id, o.id), eq(orders.status, o.status)));
  }
}