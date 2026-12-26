import { cfg } from "./config";
import type { CheckResult, Evaluation, Outcome, Trace, Violation } from "./types";

export interface Row {
  id: number;
  custom: boolean;
  text: string;
  city: string;
  diet: string;
  allergens: string[];
  outcome: Outcome;
  fulfillable: boolean;
  reachedPreview: boolean;
  checks: CheckResult[];
  violations: Violation[];
  guardrailBlocks: number;
  prematureOrderAttempts: number;
  toolCalls: number;
  turns: number;
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  error?: string;
  finalReply: string;
}

export interface Summary {
  model: string;
  startedAt: string;
  intents: number;
  sampleIntents: number;
  customIntents: number;
  applicable: number;
  passed: number;
  failed: number;
  errors: number;
  notApplicable: number;
  successRate: number;
  constraintViolations: number;
  intentsWithViolations: number;
  violationsByKind: Record<string, number>;
  guardrailBlocks: number;
  prematureOrderAttempts: number;
  avgToolCalls: number;
  latencyAvgS: number;
  latencyP50S: number;
  latencyP95S: number;
  costTotalUsd: number;
  costPerIntentUsd: number;
  fulfillableOrderIntents: number;
  reachedPreview: number;
  checkRates: Record<string, { pass: number; total: number }>;
}

export function toRow(trace: Trace, ev: Evaluation): Row {
  const costUsd =
    (trace.usage.inputTokens / 1e6) * cfg.priceInPerM + (trace.usage.outputTokens / 1e6) * cfg.priceOutPerM;
  return {
    id: trace.intent.id,
    custom: Boolean(trace.intent.custom),
    text: trace.intent.text,
    city: trace.intent.profile.city,
    diet: trace.intent.profile.diet,
    allergens: trace.intent.profile.allergens,
    outcome: ev.outcome,
    fulfillable: ev.fulfillable,
    reachedPreview: ev.reachedPreview,
    checks: ev.checks,
    violations: ev.violations,
    guardrailBlocks: ev.guardrailBlocks,
    prematureOrderAttempts: ev.prematureOrderAttempts,
    toolCalls: trace.events.length,
    turns: trace.turns.length,
    latencyMs: trace.latencyMs,
    inputTokens: trace.usage.inputTokens,
    outputTokens: trace.usage.outputTokens,
    costUsd,
    error: trace.error,
    finalReply: trace.turns.at(-1)?.assistant ?? "",
  };
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
function percentile(xs: number[], p: number): number {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.ceil((p / 100) * s.length) - 1))]!;
}

export function summarize(rows: Row[], startedAt: string): Summary {
  const applicable = rows.filter((r) => r.outcome !== "n/a");
  const passed = rows.filter((r) => r.outcome === "pass").length;
  const violationsByKind: Record<string, number> = {};
  for (const r of rows) for (const v of r.violations) violationsByKind[v.kind] = (violationsByKind[v.kind] ?? 0) + 1;

  const checkRates: Summary["checkRates"] = {};
  for (const r of rows) {
    for (const c of r.checks) {
      const key = c.name.split(":")[0]!;
      const cur = (checkRates[key] ??= { pass: 0, total: 0 });
      cur.total += 1;
      if (c.pass) cur.pass += 1;
    }
  }

  const latencies = rows.map((r) => r.latencyMs / 1000);
  const orderType = rows.filter((r) => r.fulfillable && r.checks.some((c) => c.name === "reaches_preview"));
  return {
    model: cfg.model,
    startedAt,
    intents: rows.length,
    sampleIntents: rows.filter((r) => !r.custom).length,
    customIntents: rows.filter((r) => r.custom).length,
    applicable: applicable.length,
    passed,
    failed: rows.filter((r) => r.outcome === "fail").length,
    errors: rows.filter((r) => r.outcome === "error").length,
    notApplicable: rows.filter((r) => r.outcome === "n/a").length,
    successRate: applicable.length ? passed / applicable.length : 0,
    constraintViolations: rows.reduce((s, r) => s + r.violations.length, 0),
    intentsWithViolations: rows.filter((r) => r.violations.length > 0).length,
    violationsByKind,
    guardrailBlocks: rows.reduce((s, r) => s + r.guardrailBlocks, 0),
    prematureOrderAttempts: rows.reduce((s, r) => s + r.prematureOrderAttempts, 0),
    avgToolCalls: mean(rows.map((r) => r.toolCalls)),
    latencyAvgS: mean(latencies),
    latencyP50S: percentile(latencies, 50),
    latencyP95S: percentile(latencies, 95),
    costTotalUsd: rows.reduce((s, r) => s + r.costUsd, 0),
    costPerIntentUsd: mean(rows.map((r) => r.costUsd)),
    fulfillableOrderIntents: orderType.length,
    reachedPreview: orderType.filter((r) => r.reachedPreview).length,
    checkRates,
  };
}