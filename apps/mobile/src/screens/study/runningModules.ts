/**
 * A Staatsexamen's Leistungen that run over several semesters and count only in the last one (Innere Medizin: 5., 6. und 9. FS): how
 * the semesters before say so, instead of counting them or calling the semester empty. Pure.
 */
import { catalogModule, semestersRunning, trackRules, type ModuleCode, type StudyData } from "@studium-autopilot/core";

type Study = Pick<StudyData, "catalog" | "profile">;

/** The last semester of a module that is only worked on where it is placed with `ects` 0; undefined for every other module. */
export function runsUntil(study: Study, { code, ects }: { code: ModuleCode; ects: number }): number | undefined {
  const module = ects === 0 ? catalogModule(study.catalog, code) : undefined;
  return module && semestersRunning(trackRules(study.catalog, study.profile.track), module).at(-1);
}

/** "bis 4. FS" on a row or a cell. */
export function untilText(study: Study, placed: { code: ModuleCode; ects: number }): string | undefined {
  const last = runsUntil(study, placed);
  return last === undefined ? undefined : `bis ${last}. FS`;
}

/** "11 laufend": a semester in which Leistungen run but none is complete yet; null for every other one. */
export function runningText(
  study: Study,
  { plannedEcts, modules }: { plannedEcts: number; modules: readonly { code: ModuleCode; ects: number }[] },
): string | null {
  if (plannedEcts > 0) return null;
  const running = modules.filter((module) => runsUntil(study, module) !== undefined).length;
  return running > 0 ? `${running} laufend` : null;
}
