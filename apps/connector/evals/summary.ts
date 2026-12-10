/**
 * A run's results rows and the summary a person reads: passes per case, against a baseline run on the same model when given.
 * Errored samples (the API failed after its retries) are left out of every pass count and listed.
 */
import type { EvalCase } from "./case";
import { casePasses } from "./grade";
import type { Usage } from "./cost";

export interface ResultRow {
  case: string;
  kind: EvalCase["kind"];
  model: string;
  sample: number;
  pass: boolean | null;
  failures: string[];
  error?: string;
  calls: { tool: string; args: unknown; isError: boolean; text: string }[];
  finalText: string;
  texts: string[];
  stop: string;
  steps: number;
  usage: Usage;
  cost: number;
}

export interface CaseScore {
  passed: number;
  graded: number;
  errors: number;
  pass: boolean;
}

export function scores(rows: readonly ResultRow[]): Map<string, CaseScore> {
  const byCase = new Map<string, ResultRow[]>();
  for (const row of rows) byCase.set(row.case, [...(byCase.get(row.case) ?? []), row]);
  return new Map(
    [...byCase].map(([id, list]) => {
      const graded = list.filter((row) => row.pass !== null).map((row) => row.pass === true);
      return [id, { passed: graded.filter(Boolean).length, graded: graded.length, errors: list.length - graded.length, pass: casePasses(graded) }];
    }),
  );
}

/** Rows of a results.jsonl. */
export const readRows = (text: string): ResultRow[] =>
  text
    .split(/\r?\n/)
    .filter((line) => line.trim() !== "")
    .map((line) => JSON.parse(line) as ResultRow);

const cell = (score: CaseScore | undefined) => (score ? `${score.passed}/${score.graded}${score.errors ? ` (+${score.errors} err)` : ""}` : "–");

export function summary(input: { model: string; cases: readonly EvalCase[]; rows: readonly ResultRow[]; baseline?: readonly ResultRow[] }): string {
  const now = scores(input.rows);
  const before = input.baseline ? scores(input.baseline) : undefined;
  const cost = input.rows.reduce((sum, row) => sum + row.cost, 0);
  const passed = [...now.values()].filter((score) => score.pass).length;
  const lines = [
    `# Connector tool use: ${input.model}`,
    "",
    `${passed}/${now.size} cases pass; ${input.rows.length} samples; $${cost.toFixed(2)}.`,
    "",
    before ? "| Case | Kind | Baseline | Now | |" : "| Case | Kind | Passes | |",
    before ? "|---|---|---|---|---|" : "|---|---|---|---|",
  ];
  for (const evalCase of input.cases) {
    const score = now.get(evalCase.id);
    if (!score) continue;
    const mark = score.pass ? "pass" : "**fail**";
    lines.push(before ? `| ${evalCase.id} | ${evalCase.kind} | ${cell(before.get(evalCase.id))} | ${cell(score)} | ${mark} |` : `| ${evalCase.id} | ${evalCase.kind} | ${cell(score)} | ${mark} |`);
  }
  const failing = input.rows.filter((row) => row.pass === false);
  if (failing.length) {
    lines.push("", "## Failed samples", "");
    for (const row of failing) lines.push(`- ${row.case} #${row.sample}: ${row.failures.join("; ")}`);
  }
  const errored = input.rows.filter((row) => row.pass === null);
  if (errored.length) {
    lines.push("", "## Errored samples (left out)", "");
    for (const row of errored) lines.push(`- ${row.case} #${row.sample}: ${row.error}`);
  }
  return `${lines.join("\n")}\n`;
}
