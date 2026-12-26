import { and, eq, inArray, lt } from "drizzle-orm";
import { env } from "../../config/env.js";
import { db } from "../../db/client.js";
import { orders } from "../../db/schema/index.js";
import { logger } from "../../lib/logger.js";

type Status = typeof orders.$inferSelect.status;

const STAGE_GAP_MS: Partial<Record<Status, number>> = {
  PLACED: 10_000,
  ACCEPTED: 8 * 60_000,
  PREPARING: 10 * 60_000,
  OUT_FOR_DELIVERY: 4.5 * 60_000,
};

const FLOW: ReadonlyArray<readonly [Status, Status, number]> = [
  ["PLACED", "ACCEPTED", STAGE_GAP_MS.PLACED!],
  ["ACCEPTED", "PREPARING", STAGE_GAP_MS.ACCEPTED!],
  ["PREPARING", "OUT_FOR_DELIVERY", STAGE_GAP_MS.PREPARING!],
  ["OUT_FOR_DELIVERY", "DELIVERED", STAGE_GAP_MS.OUT_FOR_DELIVERY!],
];

const ORDER: Status[] = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"];

export async function tick() {
  const now = Date.now();
  for (const [from, to, gapMs] of FLOW) {
    const cutoff = new Date(now - gapMs);
    await db
      .update(orders)
      .set({ status: to, statusUpdatedAt: new Date(now) })
      .where(and(eq(orders.status, from), lt(orders.statusUpdatedAt, cutoff)));
  }
}

export function startSimulator() {
  if (!env.SIMULATOR_ENABLED) return;
  const timer = setInterval(() => {
    tick().catch((err) => logger.error({ err }, "simulator tick failed"));
  }, 2000);
  timer.unref();
  logger.info("Order simulator on (weighted stage gaps)");
}

export async function advanceUserOrders(userId: string, now = Date.now()) {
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
    const gapMs = STAGE_GAP_MS[o.status];
    if (!gapMs) continue;
    if (now - o.statusUpdatedAt.getTime() < gapMs) continue;

    const from = ORDER.indexOf(o.status);
    if (from === -1 || from >= ORDER.length - 1) continue;

    await db
      .update(orders)
      .set({ status: ORDER[from + 1]!, statusUpdatedAt: new Date(now) })
      .where(and(eq(orders.id, o.id), eq(orders.status, o.status)));
  }
}