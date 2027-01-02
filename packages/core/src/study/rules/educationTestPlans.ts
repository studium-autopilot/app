/** Invented plans and transcripts for the education programmes' tests. */
import type { ModuleState } from "../plan/status";
import { planCheck } from "./plan";
import type { ProgrammeCatalog } from "./types";

export const passed = (code: string, grade?: number): ModuleState => ({
  code,
  status: "passed",
  ...(grade !== undefined ? { grade } : {}),
});

/** Every module of the catalog planned, except the alternatives the student doesn't take. */
export const allPlanned = (catalog: ProgrammeCatalog, ...left: string[]): ModuleState[] =>
  catalog.modules.filter((m) => !left.includes(m.code)).map((m) => ({ code: m.code, status: "planned" }));

/** The plan with one module marked as a Zusatzleistung: it no longer counts toward the degree. */
export const asAdditional = (states: readonly ModuleState[], code: string): ModuleState[] =>
  states.map((state) => (state.code === code ? { ...state, additional: true } : state));

/** The blocks a plan doesn't fill, each with what is wrong. */
export const failing = (catalog: ProgrammeCatalog, states: readonly ModuleState[], track = "standard") =>
  planCheck(catalog, states, [], track)
    .blocks.filter((block) => block.state !== "ok")
    .map((block) => [block.block, block.state]);

/** Modules a model plan starts in a term they aren't offered in, for a start in the winter semester. */
export function startsInTerm(catalog: ProgrammeCatalog): string[] {
  return Object.entries(catalog.rules).flatMap(([track, rules]) => {
    const first = new Map<string, number>();
    for (const entry of rules?.modelPlan ?? [])
      if (entry.kind === "module" && entry.studySemester < (first.get(entry.code) ?? Infinity))
        first.set(entry.code, entry.studySemester);
    return catalog.modules
      .filter((m) => m.offered.length && first.has(m.code))
      .filter((m) => !m.offered.includes((first.get(m.code) ?? 1) % 2 ? "winter" : "summer"))
      .map((m) => `${track} ${m.code}`);
  });
}
