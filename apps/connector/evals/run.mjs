/** CLI wrapper for `npm run eval -w apps/connector`. */
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const FLAGS = {
  "--model": "EVAL_MODEL",
  "--out": "EVAL_OUT",
  "--case": "EVAL_CASE",
  "--samples": "EVAL_SAMPLES",
  "--effort": "EVAL_EFFORT",
  "--concurrency": "EVAL_CONCURRENCY",
  "--baseline": "EVAL_BASELINE",
  "--cases": "EVAL_CASES_FILE",
  "--regrade": "EVAL_REGRADE",
};
const env = { ...process.env };
const args = process.argv.slice(2);
for (let i = 0; i < args.length; i++) {
  const flag = args[i];
  if (FLAGS[flag] && args[i + 1] !== undefined) env[FLAGS[flag]] = args[++i];
  else {
    console.error(`Unknown flag ${flag}. Flags: ${Object.keys(FLAGS).join(", ")}`);
    process.exit(2);
  }
}
const here = dirname(fileURLToPath(import.meta.url));
const vitest = join(here, "..", "..", "..", "node_modules", "vitest", "vitest.mjs");
const run = spawnSync(process.execPath, [vitest, "run", "--config", join(here, "vitest.config.ts")], {
  stdio: "inherit",
  env,
  cwd: join(here, ".."),
});
process.exit(run.status ?? 1);
