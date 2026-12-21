/** Runs the connector tool-use eval via Claude Code against the real MCP handler. */
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { it } from "vitest";
import { readCases, type EvalCase } from "./case";
import { runSampleClaudeCode, type AgentOptions } from "./claudeCode";
import { grade, needsThird } from "./grade";
import { readRows, summary, type ResultRow } from "./summary";
import { buildWorld } from "./world";

const here = dirname(fileURLToPath(import.meta.url));
const env = process.env;

function selectedCases(): EvalCase[] {
  const read = readCases(readFileSync(env.EVAL_CASES_FILE ?? join(here, "cases.ndjson"), "utf8"));
  if (!read.ok) throw new Error(`cases: ${read.problem}`);
  const wanted = env.EVAL_CASE ? new Set(env.EVAL_CASE.split(",").map((id) => id.trim())) : null;
  const cases = wanted ? read.value.filter((one) => wanted.has(one.id)) : read.value;
  if (wanted && cases.length !== wanted.size) throw new Error(`unknown case in ${env.EVAL_CASE}`);
  return cases;
}

async function pool<T>(tasks: (() => Promise<T>)[], limit: number): Promise<T[]> {
  const results: T[] = [];
  let next = 0;
  const worker = async () => {
    while (next < tasks.length) {
      const i = next++;
      results[i] = await (tasks[i] as () => Promise<T>)();
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, worker));
  return results;
}

async function sampleRow(evalCase: EvalCase, options: AgentOptions, sample: number): Promise<ResultRow> {
  const base = { case: evalCase.id, kind: evalCase.kind, model: options.model, sample };
  try {
    const run = await runSampleClaudeCode(evalCase, await buildWorld(evalCase.world), options);
    const graded = grade(evalCase.expect, run);
    return {
      ...base,
      pass: graded.pass,
      failures: graded.failures,
      ...run,
      calls: run.calls.map((c) => ({ ...c, text: c.text.slice(0, 2000) })),
    };
  } catch (error) {
    return {
      ...base,
      pass: null,
      failures: [],
      error: String(error),
      calls: [],
      finalText: "",
      texts: [],
      stop: "error",
      steps: 0,
      cost: 0,
    };
  }
}

it("runs the connector tool-use eval", { timeout: 0 }, async () => {
  const options: AgentOptions = {
    model: env.EVAL_MODEL ?? "claude-haiku-5-5",
    ...(env.EVAL_EFFORT ? { effort: env.EVAL_EFFORT as NonNullable<AgentOptions["effort"]> } : {}),
  };
  const cases = selectedCases();
  if (env.EVAL_REGRADE) {
    const byId = new Map(cases.map((one) => [one.id, one]));
    const rows = readRows(readFileSync(resolve(env.EVAL_REGRADE), "utf8")).flatMap((row) => {
      const c = byId.get(row.case);
      if (!c) return [];
      return row.pass === null ? [row] : [{ ...row, ...grade(c.expect, row) }];
    });
    console.log(summary({ model: rows[0]?.model ?? options.model, cases, rows }));
    return;
  }
  const out = resolve(env.EVAL_OUT ?? join(here, "runs", "latest"));
  mkdirSync(out, { recursive: true });
  const resultsFile = join(out, "results.jsonl");
  writeFileSync(resultsFile, "");
  const samples = Number(env.EVAL_SAMPLES ?? "2");
  const concurrency = Number(env.EVAL_CONCURRENCY ?? "4");
  const record = (row: ResultRow) => {
    appendFileSync(resultsFile, `${JSON.stringify(row)}\n`);
    console.log(
      `${row.case} #${row.sample}: ${row.pass === null ? `error ${row.error}` : row.pass ? "pass" : `fail: ${row.failures.join("; ")}`}`,
    );
    return row;
  };
  const runCase = async (c: EvalCase) => {
    const first = await Promise.all(
      Array.from({ length: samples }, async (_, i) => record(await sampleRow(c, options, i + 1))),
    );
    const passes = first.filter((r) => r.pass !== null).map((r) => r.pass === true);
    return samples === 2 && needsThird(passes) ? [...first, record(await sampleRow(c, options, 3))] : first;
  };
  const rows = (
    await pool(
      cases.map((c) => () => runCase(c)),
      Math.max(1, Math.floor(concurrency / samples)),
    )
  ).flat();
  const baseline = env.EVAL_BASELINE ? readRows(readFileSync(resolve(env.EVAL_BASELINE), "utf8")) : undefined;
  const text = summary({ model: options.model, cases, rows, ...(baseline ? { baseline } : {}) });
  writeFileSync(join(out, "summary.md"), text);
  console.log(`\n${text}\nResults: ${resultsFile}`);
});
