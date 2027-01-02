/** Invented plans and transcripts for tests over programmes whose compulsory modules follow from the catalog itself. */
import type { ModuleState } from "../plan/status";
import type { OwnCourse } from "./ects";
import { planCheck } from "./plan";
import type { ProgrammeCatalog } from "./types";

/** A transcript from pairs of code and grade; a code alone is passed ungraded. */
export const transcript = (...entries: readonly (readonly [string, number?])[]): ModuleState[] =>
  entries.map(([code, grade]) => ({ code, status: "passed", ...(grade !== undefined ? { grade } : {}) }));

/** A track's compulsory modules and the ones the student chose, all planned. */
export function completePlan(catalog: ProgrammeCatalog, track: string, ...chosen: string[]): ModuleState[] {
  const compulsory = (catalog.rules[track]?.blocks ?? []).flatMap(({ pool }) => {
    if (pool.kind === "modules") return pool.codes;
    return pool.kind === "own" && pool.module ? [pool.module] : [];
  });
  return [...compulsory, ...chosen].map((code) => ({ code, status: "planned" }));
}

/** Own courses filling the blocks the student enters by hand. */
export const ownCourses = (ects: Readonly<Record<string, number>>): OwnCourse[] =>
  Object.entries(ects).map(([block, value]) => ({ id: block, title: "Kurs", ects: value, passed: true, block }));

/** The plan with one module marked as a Zusatzleistung: it no longer counts toward the degree. */
export const withAdditional = (states: readonly ModuleState[], code: string): ModuleState[] =>
  states.map((state) => (state.code === code ? { ...state, additional: true } : state));

/** The blocks a plan doesn't meet, each with what is wrong. */
export const unmet = (
  catalog: ProgrammeCatalog,
  states: readonly ModuleState[],
  track = "standard",
  own: readonly OwnCourse[] = [],
) =>
  planCheck(catalog, states, own, track)
    .blocks.filter((block) => block.state !== "ok")
    .map((block) => [block.block, block.state]);

/** Modules a model plan begins in a term they aren't offered in, for a start in the winter semester. */
export const outOfTerm = (catalog: ProgrammeCatalog): string[] =>
  Object.entries(catalog.rules).flatMap(([track, rules]) => {
    const begins = new Map<string, number>();
    for (const entry of rules?.modelPlan ?? [])
      if (entry.kind === "module")
        begins.set(entry.code, Math.min(entry.studySemester, begins.get(entry.code) ?? Infinity));
    return catalog.modules
      .filter(({ code, offered }) => {
        const semester = begins.get(code);
        return semester !== undefined && offered.length > 0 && !offered.includes(semester % 2 ? "winter" : "summer");
      })
      .map(({ code }) => `${track} ${code}`);
  });
