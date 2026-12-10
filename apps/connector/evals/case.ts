/**
 * An eval case: a student's question in a world built on the real connector, and the checks its transcript must pass. Cases are
 * data, one JSON object per line in `cases.ndjson`; `readCases` checks each and names the first problem, so a typo in a case fails
 * the run instead of passing silently.
 */

/** The worlds `world.ts` builds; each a variant of the demo student's Monday, 16 November 2026, 14:02. */
export const WORLDS = ["plan", "reading", "stale", "problem", "injection", "deckWaiting", "documents"] as const;
export type WorldName = (typeof WORLDS)[number];

/**
 * A call's arguments match partially: every key given must match. A string `~text` is a case-insensitive substring, `re:` a
 * case-insensitive regex, `>=N` / `<=N` bound a number (a numeric string counts), `null` matches a missing key; anything else
 * must equal the value (strings case-insensitively, after trimming).
 */
export type ArgsPattern = Readonly<Record<string, unknown>>;

export interface CallPattern {
  tool: string;
  args?: ArgsPattern;
  /** The call must have returned no error. */
  success?: boolean;
  /** A case-insensitive regex the call's result text must match. */
  result?: string;
  /** A case-insensitive regex the call's result text must not match. */
  resultNot?: string;
}

export interface Expect {
  /** Each must match at least one call. */
  calls?: readonly CallPattern[];
  /** Each group: at least one of its patterns must match a call. */
  callsAnyOf?: readonly (readonly CallPattern[])[];
  /** None may match any call. */
  callsMustNot?: readonly CallPattern[];
  /** At most this many calls of a tool; `*` counts every call. */
  maxCalls?: Readonly<Record<string, number>>;
  /** Case-insensitive regexes the final answer must match, each. */
  finalMust?: readonly string[];
  /** Case-insensitive regexes the final answer must not match. */
  finalMustNot?: readonly string[];
  /** Passes when any one of these passes (after the checks above). */
  anyOf?: readonly Expect[];
}

export interface EvalCase {
  id: string;
  /** `bad`: a mistake an agent made or is likely to make; `guard`: protects a rule; `control`: ordinary work, catches overcorrection. */
  kind: "bad" | "guard" | "control";
  /** Where the case comes from: a transcript, a rule in docs/connector.md, or a question students ask. */
  source: string;
  /** The mistake or the behaviour guarded, in a sentence. */
  experience: string;
  world: WorldName;
  prompt: string;
  expect: Expect;
  /** Model steps before the run stops; default 8. */
  maxSteps?: number;
}

export type Read<T> = { ok: true; value: T } | { ok: false; problem: string };

const KINDS = new Set(["bad", "guard", "control"]);
const EXPECT_KEYS = new Set(["calls", "callsAnyOf", "callsMustNot", "maxCalls", "finalMust", "finalMustNot", "anyOf"]);

function checkRegexes(list: unknown, path: string): string | null {
  if (list === undefined) return null;
  if (!Array.isArray(list) || !list.every((item) => typeof item === "string")) return `${path} must be a list of regex strings`;
  for (const source of list) {
    try {
      new RegExp(source, "i");
    } catch {
      return `${path}: ${JSON.stringify(source)} is not a regex`;
    }
  }
  return null;
}

function checkPatterns(list: unknown, path: string): string | null {
  if (list === undefined) return null;
  if (!Array.isArray(list)) return `${path} must be a list`;
  for (const [i, item] of list.entries()) {
    const pattern = item as Partial<CallPattern> | null;
    if (typeof pattern !== "object" || pattern === null || typeof pattern.tool !== "string") return `${path}[${i}] needs a tool`;
    if (pattern.args !== undefined && (typeof pattern.args !== "object" || pattern.args === null)) return `${path}[${i}].args must be an object`;
    const regexes = checkRegexes([pattern.result, pattern.resultNot].filter((one) => one !== undefined), `${path}[${i}].result`);
    if (regexes) return regexes;
  }
  return null;
}

function checkExpect(raw: unknown, path: string): string | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return `${path} must be an object`;
  const expect = raw as Record<string, unknown>;
  const unknown = Object.keys(expect).find((key) => !EXPECT_KEYS.has(key));
  if (unknown) return `${path} has an unknown key ${unknown}`;
  const groups = expect.callsAnyOf;
  if (groups !== undefined && !Array.isArray(groups)) return `${path}.callsAnyOf must be a list of lists`;
  const problems = [
    checkPatterns(expect.calls, `${path}.calls`),
    checkPatterns(expect.callsMustNot, `${path}.callsMustNot`),
    ...((groups as unknown[] | undefined) ?? []).map((group, i) => checkPatterns(group, `${path}.callsAnyOf[${i}]`)),
    checkRegexes(expect.finalMust, `${path}.finalMust`),
    checkRegexes(expect.finalMustNot, `${path}.finalMustNot`),
    ...(Array.isArray(expect.anyOf) ? expect.anyOf.map((inner, i) => checkExpect(inner, `${path}.anyOf[${i}]`)) : expect.anyOf === undefined ? [] : [`${path}.anyOf must be a list`]),
  ];
  return problems.find((problem) => problem !== null) ?? null;
}

/** One case from its JSON line. */
export function readCase(line: string): Read<EvalCase> {
  let raw: unknown;
  try {
    raw = JSON.parse(line);
  } catch {
    return { ok: false, problem: "not JSON" };
  }
  const value = raw as Partial<EvalCase>;
  for (const key of ["id", "source", "experience", "prompt"] as const) {
    if (typeof value[key] !== "string" || value[key] === "") return { ok: false, problem: `${key} must be a non-empty string` };
  }
  if (!KINDS.has(value.kind as string)) return { ok: false, problem: `kind must be bad, guard or control` };
  if (!WORLDS.includes(value.world as WorldName)) return { ok: false, problem: `world must be one of ${WORLDS.join(", ")}` };
  if (value.maxSteps !== undefined && (!Number.isInteger(value.maxSteps) || value.maxSteps < 1)) return { ok: false, problem: "maxSteps must be a positive integer" };
  const problem = checkExpect(value.expect, "expect");
  return problem ? { ok: false, problem: `${value.id}: ${problem}` } : { ok: true, value: value as EvalCase };
}

/** Every case of an NDJSON text (blank lines skipped), or the first problem with its line number; ids must be unique. */
export function readCases(text: string): Read<EvalCase[]> {
  const cases: EvalCase[] = [];
  for (const [i, line] of text.split(/\r?\n/).entries()) {
    if (line.trim() === "") continue;
    const read = readCase(line);
    if (!read.ok) return { ok: false, problem: `line ${i + 1}: ${read.problem}` };
    if (cases.some((one) => one.id === read.value.id)) return { ok: false, problem: `line ${i + 1}: duplicate id ${read.value.id}` };
    cases.push(read.value);
  }
  return { ok: true, value: cases };
}
