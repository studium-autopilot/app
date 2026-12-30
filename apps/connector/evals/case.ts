/** Eval case schema and NDJSON reader. */
export const WORLDS = [
  "plan",
  "reading",
  "canteenClosed",
  "canteenHoursUnread",
  "stale",
  "problem",
  "injection",
  "deckWaiting",
  "documents",
  "files",
  "filesSilent",
  "moduleDeadlines",
  "missingMinor",
  "pointsMinor",
  "pointsDegree",
  "composedDegree",
  "cards",
  "cardsInjection",
  "setup",
] as const;
export type WorldName = (typeof WORLDS)[number];
export type ArgsPattern = Readonly<Record<string, unknown>>;

export interface CallPattern {
  tool: string;
  args?: ArgsPattern;
  success?: boolean;
  result?: string;
  resultNot?: string;
}

export interface Expect {
  calls?: readonly CallPattern[];
  callsAnyOf?: readonly (readonly CallPattern[])[];
  callsMustNot?: readonly CallPattern[];
  maxCalls?: Readonly<Record<string, number>>;
  finalMust?: readonly string[];
  finalMustNot?: readonly string[];
  anyOf?: readonly Expect[];
}

export interface EvalCase {
  id: string;
  kind: "bad" | "guard" | "control";
  source: string;
  experience: string;
  world: WorldName;
  prompt: string;
  expect: Expect;
  maxSteps?: number;
}

export type Read<T> = { ok: true; value: T } | { ok: false; problem: string };
const KINDS = new Set(["bad", "guard", "control"]);

export function readCases(text: string): Read<EvalCase[]> {
  const cases: EvalCase[] = [];
  for (const [i, line] of text.split(/\r?\n/).entries()) {
    if (!line.trim()) continue;
    let raw: Partial<EvalCase>;
    try {
      raw = JSON.parse(line) as Partial<EvalCase>;
    } catch {
      return { ok: false, problem: `line ${i + 1}: not JSON` };
    }
    if (
      !raw.id ||
      !raw.prompt ||
      !KINDS.has(raw.kind ?? "") ||
      !WORLDS.includes(raw.world as WorldName) ||
      !raw.expect
    ) {
      return { ok: false, problem: `line ${i + 1}: invalid case` };
    }
    if (cases.some((one) => one.id === raw.id)) return { ok: false, problem: `line ${i + 1}: duplicate id ${raw.id}` };
    cases.push(raw as EvalCase);
  }
  return { ok: true, value: cases };
}
