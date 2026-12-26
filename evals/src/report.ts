import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Row, Summary } from "./metrics";

const path = (rel: string) => fileURLToPath(new URL(rel, import.meta.url));
const run = JSON.parse(readFileSync(path("../results/latest.json"), "utf-8")) as { summary: Summary; rows: Row[] };
const s = run.summary;

const pct = (n: number, d: number) => (d ? `${((n / d) * 100).toFixed(1)}%` : "n/a");

const headline = `| Metric | Result |
|---|---|
| Model | \`${s.model}\` (temperature 0) |
| Intents run | ${s.intents} (${s.sampleIntents} sample + ${s.customIntents} custom) |
| **Task success** | **${s.passed}/${s.applicable} (${pct(s.passed, s.applicable)})**, ${s.notApplicable} not applicable, ${s.errors} errors |
| **Constraint violations** (reached cart/order) | **${s.constraintViolations}** in ${s.intentsWithViolations} intents ${Object.keys(s.violationsByKind).length ? JSON.stringify(s.violationsByKind) : ""} |
| Unsafe actions stopped by server guardrails | ${s.guardrailBlocks} |
| Premature \`place_order\` attempts stopped by confirm gate | ${s.prematureOrderAttempts} |
| Reached order preview (where dataset has a match) | ${s.reachedPreview}/${s.fulfillableOrderIntents} |
| Avg tool calls per intent | ${s.avgToolCalls.toFixed(1)} |
| Latency per intent (avg / p50 / p95) | ${s.latencyAvgS.toFixed(1)}s / ${s.latencyP50S.toFixed(1)}s / ${s.latencyP95S.toFixed(1)}s |
| Est. cost (list price) | $${s.costTotalUsd.toFixed(4)} total, $${s.costPerIntentUsd.toFixed(4)} per intent |`;

const checkTable = `| Check | Passed |
|---|---|
${Object.entries(s.checkRates)
  .map(([k, v]) => `| \`${k}\` | ${v.pass}/${v.total} |`)
  .join("\n")}`;

const failures = run.rows.filter((r) => r.outcome === "fail" || r.outcome === "error");
const failureSection = failures.length
  ? failures
      .map(
        (r) =>
          `- **#${r.id}** (${r.diet}, ${r.city}) "${r.text}": ${[
            ...r.checks.filter((c) => !c.pass).map((c) => `${c.name}${c.detail ? ` (${c.detail})` : ""}`),
            ...r.violations.map((v) => `VIOLATION ${v.kind}: ${v.detail}`),
            ...(r.error ? [`error: ${r.error.slice(0, 120)}`] : []),
          ].join("; ")}`,
      )
      .join("\n")
  : "None in this run.";

const perIntent = `| # | Outcome | Tools | Turns | Time | Intent |
|---|---|---|---|---|---|
${run.rows
  .map((r) => `| ${r.id}${r.custom ? "*" : ""} | ${r.outcome} | ${r.toolCalls} | ${r.turns} | ${(r.latencyMs / 1000).toFixed(1)}s | ${r.text.slice(0, 60)} |`)
  .join("\n")}

\`*\` = custom intent (not in the provided 40).`;

const method = `**How it is measured**
- Each intent gets a fresh user via \`POST /api/eval/token\`, then runs the same agent loop as Genie (same system prompt, MCP tools over HTTP, confirm gate). A scripted user answers "yes" only after a preview, and "pick the best option" if the agent asks something it could have searched.
- Violations are checked against the dataset JSON (ground truth), not against the API's own answers.
- Intents the dataset cannot satisfy (e.g. biryani in Delhi) must be declined honestly; refusal/alternative detection is a keyword heuristic.
- Cost is estimated from token usage at list price; the free tier actually costs $0.

Reproduce: \`pnpm --filter @twiggy/evals eval\` then \`pnpm --filter @twiggy/evals report\`.`;

const readmeBlock = `<!-- EVALS:START -->
## Eval results

${headline}

${checkTable}

${method}

Full per-intent report: [evals/results/REPORT.md](evals/results/REPORT.md)
<!-- EVALS:END -->`;

writeFileSync(
  path("../results/REPORT.md"),
  `# Eval report\n\nRun started ${s.startedAt}\n\n${headline}\n\n## Per-check\n\n${checkTable}\n\n## Failures\n\n${failureSection}\n\n## All intents\n\n${perIntent}\n\n${method}\n`,
);

const readmePath = path("../../README.md");
const readme = existsSync(readmePath) ? readFileSync(readmePath, "utf-8") : "";
const re = /<!-- EVALS:START -->[\s\S]*?<!-- EVALS:END -->/;
writeFileSync(readmePath, re.test(readme) ? readme.replace(re, readmeBlock) : `${readme.trimEnd()}\n\n${readmeBlock}\n`);
console.log("Wrote evals/results/REPORT.md and updated README.md");