/**
 * A catalog for the year its student starts in. Where modules run only every second year (Katholische Theologie), the handbook
 * prints two plans: one for a start in an even year, one for an odd year (`ProgrammeCatalog.oddYears`). Everything else of the
 * catalog stays, its id too, so nothing a student stored depends on the start.
 */
import type { ProgrammeCatalog } from "../rules/types";
import { parseSemesterName, type SemesterName } from "../semester/semesterName";

/** Whether the study year a start falls in began in an odd year; a start in summer belongs to the year that began the October before. */
function inOddYear(start: SemesterName): boolean {
  const semester = parseSemesterName(start);
  return semester !== null && (semester.term === "winter" ? semester.year : semester.year - 1) % 2 === 1;
}

const ODD = new WeakMap<ProgrammeCatalog, ProgrammeCatalog>();

/** The catalog with the odd years' plan in the place of the even years'; itself where both are one. */
export function oddYearCatalog(catalog: ProgrammeCatalog): ProgrammeCatalog {
  const { oddYears } = catalog;
  if (!oddYears) return catalog;
  const held = ODD.get(catalog);
  if (held) return held;
  const rules = Object.entries(catalog.rules).map(([track, own]) => [
    track,
    { ...own, modelPlan: oddYears.modelPlan[track] ?? own.modelPlan },
  ]);
  const made = {
    ...catalog,
    rules: Object.fromEntries(rules),
    modules: catalog.modules.map((module) => ({
      ...module,
      recommendedSemester: oddYears.recommendedSemester[module.code] ?? module.recommendedSemester,
    })),
  };
  ODD.set(catalog, made);
  return made;
}

/** The catalog as a student who started in `start` studies it; without a start, the even years' plan. */
export function forStudyStart(catalog: ProgrammeCatalog, start: SemesterName | null | undefined): ProgrammeCatalog {
  return start && inOddYear(start) ? oddYearCatalog(catalog) : catalog;
}
