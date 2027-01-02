/**
 * The Schwerpunktbereich a law student chose (`ProgrammeCatalog.focus`). The choice is the `countsIn` of the module that stands
 * for the Schwerpunktstudium, where every other catalog keeps the area a module counts in: it syncs and is told to a linked
 * assistant as that is, and an app that doesn't know it leaves it alone.
 */
import { stateOf, type ModuleState } from "../plan/status";
import type { FocusArea, FocusCourse, ProgrammeCatalog, Term } from "./types";

/** Null while the choice is open, or where the catalog no longer has the stored one. */
export function focusArea(catalog: ProgrammeCatalog, states: readonly ModuleState[]): FocusArea | null {
  const { focus } = catalog;
  const chosen = focus && stateOf(states, focus.module)?.countsIn;
  return focus?.areas.find((area) => area.id === chosen) ?? null;
}

/** The Schwerpunkt matters from the study semester the faculty plans it for, or as soon as one is chosen. */
export function focusRelevant(
  catalog: ProgrammeCatalog,
  states: readonly ModuleState[],
  studySemester: number | null,
): boolean {
  const { focus } = catalog;
  return !!focus && (focusArea(catalog, states) !== null || (studySemester ?? 0) >= focus.fromStudySemester);
}

/** The Semesterwochenstunden the compulsory courses take together, a range where the plan prints one. */
export function compulsorySws(area: FocusArea): { min: number; max: number } {
  const sum = (part: string) => part.split("+").reduce((total, n) => total + Number(n), 0);
  return area.courses
    .filter((course) => course.duty === "compulsory")
    .reduce(
      ({ min, max }, { sws }) => {
        const parts = sws.split("–").map(sum);
        return { min: min + (parts[0] ?? 0), max: max + (parts.at(-1) ?? 0) };
      },
      { min: 0, max: 0 },
    );
}

export interface FocusGroup {
  duty: FocusCourse["duty"];
  /** The one semester the courses are held in; null for those of either. */
  term: Term | null;
  courses: readonly FocusCourse[];
}

/** The courses by semester, `first` the one to lead (the running one), each with the compulsory ones apart from the others. */
export function focusGroups(area: FocusArea, first: Term): FocusGroup[] {
  const terms = [first, first === "winter" ? "summer" : "winter", null] as const;
  const duties = ["compulsory", "choice", "elective"] as const;
  const termOf = (course: FocusCourse) => (course.terms.length === 1 ? course.terms[0] : null);
  return terms
    .flatMap((term) =>
      duties.map((duty) => ({
        duty,
        term,
        courses: area.courses.filter((course) => course.duty === duty && termOf(course) === term),
      })),
    )
    .filter((group) => group.courses.length > 0);
}
