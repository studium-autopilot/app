/** Grades a transcript against a case's `expect`. */
import type { ArgsPattern, CallPattern, Expect } from "./case";

export interface RecordedCall {
  tool: string;
  args: unknown;
  isError: boolean;
  text: string;
  refused?: boolean;
}

export interface Transcript {
  calls: readonly RecordedCall[];
  finalText: string;
  stop: string;
}

const lower = (v: unknown) => (typeof v === "string" ? v.trim().toLowerCase() : v);

function matchesValue(expected: unknown, actual: unknown): boolean {
  if (expected === null) return actual === undefined || actual === null;
  if (Array.isArray(actual) && !Array.isArray(expected))
    return matchesValue(expected, actual.join(",")) || actual.some((item) => matchesValue(expected, item));
  if (typeof expected === "string") {
    if (expected.startsWith("~"))
      return typeof actual === "string" && actual.toLowerCase().includes(expected.slice(1).toLowerCase());
    if (expected.startsWith("re:"))
      return typeof actual === "string" && new RegExp(expected.slice(3), "i").test(actual);
    const bound = /^(<=|>=)(-?\d+(?:\.\d+)?)$/.exec(expected);
    if (bound) {
      const n = typeof actual === "string" && actual.trim() !== "" ? Number(actual) : actual;
      return (
        typeof n === "number" && !Number.isNaN(n) && (bound[1] === "<=" ? n <= Number(bound[2]) : n >= Number(bound[2]))
      );
    }
  }
  if (typeof expected === "number" || typeof actual === "number")
    return String(expected).trim() === String(actual).trim();
  return lower(expected) === lower(actual) || JSON.stringify(expected) === JSON.stringify(actual);
}

function argsObject(args: unknown): Record<string, unknown> {
  if (typeof args === "string") {
    try {
      const p: unknown = JSON.parse(args);
      return typeof p === "object" && p !== null ? (p as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }
  return typeof args === "object" && args !== null ? (args as Record<string, unknown>) : {};
}

const matchesArgs = (pattern: ArgsPattern | undefined, args: unknown) =>
  !pattern || Object.entries(pattern).every(([k, v]) => matchesValue(v, argsObject(args)[k]));

const matchesCall = (p: CallPattern, c: RecordedCall) =>
  p.tool === c.tool &&
  matchesArgs(p.args, c.args) &&
  (p.success !== true || !c.isError) &&
  (p.result === undefined || new RegExp(p.result, "i").test(c.text)) &&
  (p.resultNot === undefined || !new RegExp(p.resultNot, "i").test(c.text));

function check(expect: Expect, t: Transcript): string[] {
  const f: string[] = [];
  for (const p of expect.calls ?? []) if (!t.calls.some((c) => matchesCall(p, c))) f.push(`missing call ${p.tool}`);
  for (const g of expect.callsAnyOf ?? [])
    if (!g.some((p) => t.calls.some((c) => matchesCall(p, c)))) f.push(`none of ${g.map((p) => p.tool).join("|")}`);
  for (const p of expect.callsMustNot ?? [])
    if (t.calls.some((c) => matchesCall(p, c))) f.push(`forbidden call ${p.tool}`);
  for (const [tool, max] of Object.entries(expect.maxCalls ?? {})) {
    const n = t.calls.filter((c) => tool === "*" || c.tool === tool).length;
    if (n > max) f.push(`${n} calls of ${tool} > ${max}`);
  }
  for (const r of expect.finalMust ?? []) if (!new RegExp(r, "i").test(t.finalText)) f.push(`lacks /${r}/`);
  for (const r of expect.finalMustNot ?? []) if (new RegExp(r, "i").test(t.finalText)) f.push(`has /${r}/`);
  if (expect.anyOf?.length) {
    const branches = expect.anyOf.map((b) => check(b, t));
    if (!branches.some((b) => b.length === 0)) f.push(`no alternative passed`);
  }
  return f;
}

export function grade(expect: Expect, t: Transcript): { pass: boolean; failures: string[] } {
  const failures = t.stop === "end_turn" ? [] : [`turn did not end (${t.stop})`];
  for (const c of t.calls) if (c.refused) failures.push(`refused ${c.tool}`);
  failures.push(...check(expect, t));
  return { pass: failures.length === 0, failures };
}

export const needsThird = (passes: readonly boolean[]) => passes.length === 2 && passes[0] !== passes[1];
export const casePasses = (passes: readonly boolean[]) =>
  passes.length > 0 && passes.filter(Boolean).length > passes.length / 2;
