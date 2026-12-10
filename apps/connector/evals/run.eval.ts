/**
 * The eval run, started by `run.mjs` (flags become `EVAL_*` variables) under Vitest, which resolves the connector's test helpers.
 * Each case runs its samples (2, a 3rd when they disagree) with a few in flight; every sample becomes a row of results.jsonl, and
 * summary.md says what passed. The backend is Claude Code (`claudeCode.ts`, the default) or the Messages API (`agent.ts`). A dry
 * run prints the first API request of each selected case and calls no model.
 */
import Anthropic from "@anthropic-ai/sdk";
import { mkdirSync, readFileSync, writeFileSync, appendFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { it } from "vitest";
import { firstRequest, runSample, type AgentOptions } from "./agent";
import { readCases, type EvalCase } from "./case";
import { costOf, emptyUsage } from "./cost";
import { grade, needsThird } from "./grade";
import { readRows, summary, type ResultRow } from "./summary";
import { runSampleClaudeCode } from "./claudeCode";
import { buildWorld, type World } from "./world";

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

/** Runs `tasks` with at most `limit` in flight. */
async function pool<T>(tasks: (() => Promise<T>)[], limit: number): Promise<T[]> {
  const results: T[] = [];
  let next = 0;
  const worker = async () => {
    while (next < tasks.length) {
      const index = next++;
      results[index] = await (tasks[index] as () => Promise<T>)();
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, worker));
  return results;
}

/** The API backend's client, or null for Claude Code. */
type Backend = Anthropic | null;

async function sampleRow(backend: Backend, evalCase: EvalCase, world: World, options: AgentOptions, sample: number): Promise<ResultRow> {
  const base = { case: evalCase.id, kind: evalCase.kind, model: options.model, sample };
  try {
    const run = backend ? { ...(await runSample(backend, evalCase, world, options)), cost: undefined } : await runSampleClaudeCode(evalCase, world, options);
    const graded = grade(evalCase.expect, run);
    const calls = run.calls.map((call) => ({ ...call, text: call.text.slice(0, 2000) }));
    return { ...base, pass: graded.pass, failures: graded.failures, ...run, calls, cost: run.cost ?? costOf(options.model, run.usage) };
  } catch (error) {
    return { ...base, pass: null, failures: [], error: String(error), calls: [], finalText: "", texts: [], stop: "error", steps: 0, usage: emptyUsage(), cost: 0 };
  }
}

it("runs the connector tool-use eval", { timeout: 0 }, async () => {
  const options: AgentOptions = { model: env.EVAL_MODEL ?? "claude-haiku-5-5", ...(env.EVAL_EFFORT ? { effort: env.EVAL_EFFORT as AgentOptions["effort"] } : {}) };
  const cases = selectedCases();
  // Regrade: saved rows against this checkout's cases and grader, without a model call (a world change needs fresh samples).
  if (env.EVAL_REGRADE) {
    const byId = new Map(cases.map((one) => [one.id, one]));
    const rows = readRows(readFileSync(resolve(env.EVAL_REGRADE), "utf8")).flatMap((row) => {
      const evalCase = byId.get(row.case);
      if (!evalCase) return [];
      if (row.pass === null) return [row];
      const graded = grade(evalCase.expect, row);
      return [{ ...row, pass: graded.pass, failures: graded.failures }];
    });
    console.log(summary({ model: rows[0]?.model ?? options.model, cases, rows }));
    return;
  }
  const worlds = new Map<string, World>();
  for (const evalCase of cases) if (!worlds.has(evalCase.world)) worlds.set(evalCase.world, await buildWorld(evalCase.world));
  const worldOf = (evalCase: EvalCase) => worlds.get(evalCase.world) as World;
  if (env.EVAL_DRY === "1") {
    for (const evalCase of cases) console.log(JSON.stringify(firstRequest(evalCase, worldOf(evalCase), options), null, 1));
    return;
  }
  // World state (a deck sent, a plan change queued) is per sample: each sample gets a fresh world of its kind.
  const fresh = (evalCase: EvalCase) => buildWorld(evalCase.world);
  const out = resolve(env.EVAL_OUT ?? join(here, "runs", "latest"));
  mkdirSync(out, { recursive: true });
  const resultsFile = join(out, "results.jsonl");
  writeFileSync(resultsFile, "");
  // The API itself, never a base URL the shell carries: an agent's shell may point at a proxy for pooled subscriptions, which
  // serve Claude Code only. A run bills the key in ANTHROPIC_API_KEY.
  const client: Backend =
    env.EVAL_BACKEND === "api" ? new Anthropic({ baseURL: "https://api.anthropic.com", apiKey: env.ANTHROPIC_API_KEY ?? null, authToken: null, maxRetries: 6 }) : null;
  const samples = Number(env.EVAL_SAMPLES ?? "2");
  const concurrency = Number(env.EVAL_CONCURRENCY ?? "4");
  console.log(`backend ${client ? "api" : "claude-code"}, model ${options.model}, ${cases.length} cases`);
  const record = (row: ResultRow) => {
    appendFileSync(resultsFile, `${JSON.stringify(row)}\n`);
    console.log(`${row.case} #${row.sample}: ${row.pass === null ? `error ${row.error}` : row.pass ? "pass" : `fail: ${row.failures.join("; ")}`}`);
    return row;
  };
  const runCase = async (evalCase: EvalCase) => {
    const first = await Promise.all(Array.from({ length: samples }, async (_, i) => record(await sampleRow(client, evalCase, await fresh(evalCase), options, i + 1))));
    const passes = first.filter((row) => row.pass !== null).map((row) => row.pass === true);
    if (samples === 2 && needsThird(passes)) return [...first, record(await sampleRow(client, evalCase, await fresh(evalCase), options, 3))];
    return first;
  };
  const rows = (await pool(cases.map((evalCase) => () => runCase(evalCase)), Math.max(1, Math.floor(concurrency / samples)))).flat();
  const baseline = env.EVAL_BASELINE ? readRows(readFileSync(resolve(env.EVAL_BASELINE), "utf8")) : undefined;
  const text = summary({ model: options.model, cases, rows, ...(baseline ? { baseline } : {}) });
  writeFileSync(join(out, "summary.md"), text);
  console.log(`\n${text}\nResults: ${resultsFile}`);
});
