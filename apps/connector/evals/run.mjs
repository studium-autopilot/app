/**
 * `npm run eval -w apps/connector -- --model claude-haiku-5-5 --out evals/runs/haiku [--backend claude-code|api] [--case a,b]
 * [--samples 2] [--effort low] [--concurrency 4] [--baseline <results.jsonl>] [--cases <file.ndjson>] [--dry-run]
 * [--regrade <results.jsonl>]`: the flags
 * become `EVAL_*` variables for `run.eval.ts`, which Vitest runs. The API backend bills `ANTHROPIC_API_KEY`; Claude Code
 * authenticates as `claudeCode.ts` says; a dry run needs neither.
 */
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const FLAGS = { "--backend": "EVAL_BACKEND", "--model": "EVAL_MODEL", "--out": "EVAL_OUT", "--case": "EVAL_CASE", "--samples": "EVAL_SAMPLES", "--effort": "EVAL_EFFORT", "--concurrency": "EVAL_CONCURRENCY", "--baseline": "EVAL_BASELINE", "--cases": "EVAL_CASES_FILE", "--regrade": "EVAL_REGRADE" };
const env = { ...process.env };
const args = process.argv.slice(2);
for (let i = 0; i < args.length; i++) {
  const flag = args[i];
  if (flag === "--dry-run") env.EVAL_DRY = "1";
  else if (FLAGS[flag] && args[i + 1] !== undefined) env[FLAGS[flag]] = args[++i];
  else {
    console.error(`Unknown flag ${flag}. Flags: ${[...Object.keys(FLAGS), "--dry-run"].join(", ")}`);
    process.exit(2);
  }
}
if (env.EVAL_BACKEND !== undefined && !["api", "claude-code"].includes(env.EVAL_BACKEND)) {
  console.error("--backend is claude-code (default) or api.");
  process.exit(2);
}
if (env.EVAL_DRY !== "1" && !env.EVAL_REGRADE && env.EVAL_BACKEND === "api" && !env.ANTHROPIC_API_KEY) {
  console.error("Set ANTHROPIC_API_KEY (a Console key; the run bills it), or pass --dry-run.");
  process.exit(2);
}
const here = dirname(fileURLToPath(import.meta.url));
const vitest = join(here, "..", "..", "..", "node_modules", "vitest", "vitest.mjs");
const run = spawnSync(process.execPath, [vitest, "run", "--config", join(here, "vitest.config.ts")], { stdio: "inherit", env, cwd: join(here, "..") });
process.exit(run.status ?? 1);
