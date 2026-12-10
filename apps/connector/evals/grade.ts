/**
 * Grading a transcript against a case's `expect`: plain logic, so `grade.test.ts` pins it in CI. Every failure is named, so a
 * results row says why a sample failed without reading the transcript first.
 */
import type { ArgsPattern, CallPattern, Expect } from "./case";

/** One tool call the agent made, as the connector answered it. */
export interface RecordedCall {
  tool: string;
  args: unknown;
  isError: boolean;
  /** The result's text (the JSON the connector sent). */
  text: string;
  /** The client answered the call itself and never sent it: a name it doesn't have (`claudeCode.ts`). */
  refused?: boolean;
}

export interface Transcript {
  calls: readonly RecordedCall[];
  /** The text of the last assistant message, once the turn ended; "" when it didn't. */
  finalText: string;
  /** Why the loop stopped: the model ended its turn, ran out of steps, or another stop reason. */
  stop: "end_turn" | "max_steps" | string;
}

export interface Grade {
  pass: boolean;
  failures: string[];
}

const lower = (value: unknown) => (typeof value === "string" ? value.trim().toLowerCase() : value);

function matchesValue(expected: unknown, actual: unknown): boolean {
  if (expected === null) return actual === undefined || actual === null;
  // A list the agent sent (chapter ids, modules) matches when the whole list, joined as the connector reads it, or one item does.
  if (Array.isArray(actual) && !Array.isArray(expected)) return matchesValue(expected, actual.join(",")) || actual.some((item) => matchesValue(expected, item));
  if (typeof expected === "string") {
    if (expected.startsWith("~")) return typeof actual === "string" && actual.toLowerCase().includes(expected.slice(1).toLowerCase());
    if (expected.startsWith("re:")) return typeof actual === "string" && new RegExp(expected.slice(3), "i").test(actual);
    const bound = /^(<=|>=)(-?\d+(?:\.\d+)?)$/.exec(expected);
    if (bound) {
      const number = typeof actual === "string" && actual.trim() !== "" ? Number(actual) : actual;
      if (typeof number !== "number" || Number.isNaN(number)) return false;
      return bound[1] === "<=" ? number <= Number(bound[2]) : number >= Number(bound[2]);
    }
  }
  // A number may come as a string and the other way round, as the connector reads it (`share: 60`, `days: "14"`).
  if (typeof expected === "number" || typeof actual === "number") return String(expected).trim() === String(actual).trim();
  return lower(expected) === lower(actual) || JSON.stringify(expected) === JSON.stringify(actual);
}

/** `args` sent as a JSON string count as the object they encode, as the connector reads them. */
function argsObject(args: unknown): Record<string, unknown> {
  if (typeof args === "string") {
    try {
      const parsed: unknown = JSON.parse(args);
      return typeof parsed === "object" && parsed !== null ? (parsed as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }
  return typeof args === "object" && args !== null ? (args as Record<string, unknown>) : {};
}

export function matchesArgs(pattern: ArgsPattern | undefined, args: unknown): boolean {
  if (!pattern) return true;
  const actual = argsObject(args);
  return Object.entries(pattern).every(([key, expected]) => matchesValue(expected, actual[key]));
}

export const matchesCall = (pattern: CallPattern, call: RecordedCall) =>
  pattern.tool === call.tool &&
  matchesArgs(pattern.args, call.args) &&
  (pattern.success !== true || !call.isError) &&
  (pattern.result === undefined || new RegExp(pattern.result, "i").test(call.text)) &&
  (pattern.resultNot === undefined || !new RegExp(pattern.resultNot, "i").test(call.text));

const describe = (pattern: CallPattern) =>
  `${pattern.tool}${pattern.args ? ` ${JSON.stringify(pattern.args)}` : ""}${pattern.success ? " (success)" : ""}` +
  `${pattern.result ? ` result /${pattern.result}/` : ""}${pattern.resultNot ? ` result without /${pattern.resultNot}/` : ""}`;

function checkOwn(expect: Expect, transcript: Transcript): string[] {
  const failures: string[] = [];
  const { calls, finalText } = transcript;
  for (const pattern of expect.calls ?? []) {
    if (!calls.some((call) => matchesCall(pattern, call))) failures.push(`missing call ${describe(pattern)}`);
  }
  for (const group of expect.callsAnyOf ?? []) {
    if (!group.some((pattern) => calls.some((call) => matchesCall(pattern, call)))) failures.push(`none of ${group.map(describe).join(" | ")}`);
  }
  for (const pattern of expect.callsMustNot ?? []) {
    if (calls.some((call) => matchesCall(pattern, call))) failures.push(`forbidden call ${describe(pattern)}`);
  }
  for (const [tool, max] of Object.entries(expect.maxCalls ?? {})) {
    const count = calls.filter((call) => tool === "*" || call.tool === tool).length;
    if (count > max) failures.push(`${count} calls of ${tool}, at most ${max}`);
  }
  for (const source of expect.finalMust ?? []) {
    if (!new RegExp(source, "i").test(finalText)) failures.push(`final answer lacks /${source}/`);
  }
  for (const source of expect.finalMustNot ?? []) {
    if (new RegExp(source, "i").test(finalText)) failures.push(`final answer has /${source}/`);
  }
  return failures;
}

function check(expect: Expect, transcript: Transcript): string[] {
  const failures = checkOwn(expect, transcript);
  if (!expect.anyOf?.length) return failures;
  const branches = expect.anyOf.map((branch) => check(branch, transcript));
  if (branches.some((branch) => branch.length === 0)) return failures;
  return [...failures, `no alternative passed: ${branches.map((branch) => branch.join("; ")).join(" || ")}`];
}

/**
 * A sample passes when its turn ended, every call reached the server and every check holds. A call the client refused (a tool's
 * bare name) fails every case: a model that gets "No such tool" may tell the student the connector is broken.
 */
export function grade(expect: Expect, transcript: Transcript): Grade {
  const failures = transcript.stop === "end_turn" ? [] : [`turn did not end (${transcript.stop})`];
  for (const call of transcript.calls) if (call.refused) failures.push(`called ${call.tool}, a name the client doesn't have`);
  failures.push(...check(expect, transcript));
  return { pass: failures.length === 0, failures };
}

/** Samples a case needs: 2, and a third when the first two disagree. */
export const needsThird = (passes: readonly boolean[]) => passes.length === 2 && passes[0] !== passes[1];

/** A case fails when half or more of its graded samples fail (errored samples are left out). */
export const casePasses = (passes: readonly boolean[]) => passes.length > 0 && passes.filter(Boolean).length > passes.length / 2;
