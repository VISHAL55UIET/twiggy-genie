import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { runIntent } from "./agent-runner";
import { evaluate } from "./checks";
import { cfg } from "./config";
import { loadGroundTruth } from "./ground-truth";
import { summarize, toRow, type Row } from "./metrics";
import type { Intent, Trace } from "./types";

const args = process.argv.slice(2);
const flag = (n: string) => {
  const i = args.indexOf(`--${n}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const has = (n: string) => args.includes(`--${n}`);

const readJson = <T>(rel: string): T => JSON.parse(readFileSync(fileURLToPath(new URL(rel, import.meta.url)), "utf-8")) as T;

async function pool<T, R>(items: T[], n: number, fn: (x: T, i: number) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: n }, async () => {
      for (;;) {
        const i = next++;
        if (i >= items.length) return;
        out[i] = await fn(items[i]!, i);
      }
    }),
  );
  return out;
}

async function ensureUp(name: string, url: string) {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(String(res.status));
  } catch {
    console.error(`${name} is not reachable at ${url}. Start it first (pnpm --filter ... dev).`);
    process.exit(2);
  }
}

async function main() {
  await ensureUp("API", `${cfg.apiUrl}/health`);
  await ensureUp("MCP server", cfg.mcpUrl.replace(/\/mcp$/, "/health"));
  if (!process.env.GOOGLE_GENERATIVE_AI_API_KEY) {
    console.error("GOOGLE_GENERATIVE_AI_API_KEY missing in .env");
    process.exit(2);
  }

  let intents = readJson<Intent[]>("../intents/intents.json");
  if (!has("no-custom")) intents = intents.concat(readJson<Intent[]>("../intents/custom.json"));
  const only = flag("only");
  if (only) {
    const ids = new Set(only.split(",").map(Number));
    intents = intents.filter((i) => ids.has(i.id));
  }
  const limit = flag("limit");
  if (limit) intents = intents.slice(0, Number(limit));
  const concurrency = Number(flag("concurrency") ?? 1);

  const truth = loadGroundTruth();
  const startedAt = new Date().toISOString();
  console.log(`Running ${intents.length} intents with ${cfg.model} (concurrency ${concurrency})\n`);

  let done = 0;
  const traces: Trace[] = [];
  const rows: Row[] = await pool(intents, concurrency, async (intent) => {
    const trace = await runIntent(intent);
    const ev = evaluate(trace, truth);
    const row = toRow(trace, ev);
    traces.push(trace);
    done += 1;
    const bad = ev.checks.filter((c) => !c.pass).map((c) => c.name);
    console.log(
      `[${done}/${intents.length}] #${intent.id} ${row.outcome.toUpperCase().padEnd(5)} ${(row.latencyMs / 1000).toFixed(1)}s ` +
        `${row.toolCalls} tools  ${intent.text.slice(0, 50)}` +
        (bad.length ? `  FAILED: ${bad.join(", ")}` : "") +
        (row.violations.length ? `  VIOLATIONS: ${row.violations.map((v) => v.kind).join(", ")}` : "") +
        (row.error ? `  ERROR: ${row.error.slice(0, 80)}` : ""),
    );
    return row;
  });
  rows.sort((a, b) => a.id - b.id);

  const summary = summarize(rows, startedAt);
  const dir = fileURLToPath(new URL("../results/", import.meta.url));
  mkdirSync(dir, { recursive: true });
  const file = `${dir}run-${startedAt.replace(/[:.]/g, "-")}.json`;
  writeFileSync(file, JSON.stringify({ summary, rows, traces }, null, 2));
  copyFileSync(file, `${dir}latest.json`);

  console.log(
    `\nSuccess ${summary.passed}/${summary.applicable} (${(summary.successRate * 100).toFixed(1)}%), n/a ${summary.notApplicable}, errors ${summary.errors}` +
      `\nConstraint violations: ${summary.constraintViolations}` +
      `\nAvg tool calls: ${summary.avgToolCalls.toFixed(1)}  Latency avg/p50/p95: ${summary.latencyAvgS.toFixed(1)}/${summary.latencyP50S.toFixed(1)}/${summary.latencyP95S.toFixed(1)}s` +
      `\nEst. cost: $${summary.costTotalUsd.toFixed(4)}\nSaved ${file}`,
  );
  process.exitCode = summary.constraintViolations > 0 ? 1 : 0;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});