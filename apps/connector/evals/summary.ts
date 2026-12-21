/** Formats eval results into a compact Markdown summary table. */
import type { EvalCase } from "./case";
import { casePasses } from "./grade";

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
  cost: number;
}

export const readRows = (text: string): ResultRow[] =>
  text
    .split(/\r?\n/)
    .filter((line) => line.trim() !== "")
    .map((line) => JSON.parse(line) as ResultRow);

function scores(rows: readonly ResultRow[]) {
  const byCase = new Map<string, ResultRow[]>();
  for (const row of rows) byCase.set(row.case, [...(byCase.get(row.case) ?? []), row]);
  return new Map(
    [...byCase].map(([id, list]) => {
      const graded = list.filter((r) => r.pass !== null).map((r) => r.pass === true);
      return [
        id,
        {
          passed: graded.filter(Boolean).length,
          graded: graded.length,
          errors: list.length - graded.length,
          pass: casePasses(graded),
        },
      ];
    }),
  );
}

export function summary(input: {
  model: string;
  cases: readonly EvalCase[];
  rows: readonly ResultRow[];
  baseline?: readonly ResultRow[];
}): string {
  const now = scores(input.rows);
  const before = input.baseline ? scores(input.baseline) : undefined;
  const cost = input.rows.reduce((sum, r) => sum + r.cost, 0);
  const passed = [...now.values()].filter((s) => s.pass).length;
  const cell = (s?: { passed: number; graded: number; errors: number }) =>
    s ? `${s.passed}/${s.graded}${s.errors ? ` (+${s.errors} err)` : ""}` : "–";
  const lines = [
    `# Connector eval: ${input.model}`,
    "",
    `${passed}/${now.size} pass; ${input.rows.length} samples; $${cost.toFixed(2)}.`,
    "",
    before ? "| Case | Kind | Baseline | Now | |" : "| Case | Kind | Passes | |",
    before ? "|---|---|---|---|---|" : "|---|---|---|---|",
  ];
  for (const c of input.cases) {
    const s = now.get(c.id);
    if (!s) continue;
    lines.push(
      before
        ? `| ${c.id} | ${c.kind} | ${cell(before.get(c.id))} | ${cell(s)} | ${s.pass ? "pass" : "**fail**"} |`
        : `| ${c.id} | ${c.kind} | ${cell(s)} | ${s.pass ? "pass" : "**fail**"} |`,
    );
  }
  const failing = input.rows.filter((r) => r.pass === false);
  if (failing.length)
    lines.push("", "## Failed", "", ...failing.map((r) => `- ${r.case} #${r.sample}: ${r.failures.join("; ")}`));
  return `${lines.join("\n")}\n`;
}
