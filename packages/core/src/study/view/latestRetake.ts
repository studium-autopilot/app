/**
 * The latest semester a failed exam may be repeated in: the exam rules' (`retakeDeadline`), and never one after the semester the
 * Orientierungsprüfung, or a module deadline, has to be passed in. An exam of the 2nd study semester may be repeated "spätestens im
 * zweiten Semester" after it, the 4th, but where its module has to be passed by the end of the 3rd the claim is lost before. One of
 * several modules to choose from keeps its own retake's semester, whichever of them the student has passed.
 */
import type { ModuleCode } from "../../moduleCode";
import type { IsoDate } from "../../time/isoDate";
import type { StudyData } from "../data";
import { retakeDeadline } from "../regulations/examDates";
import { moduleProcedureOf } from "../regulations/partRules";
import { orientationRuleOf, trackRules } from "../rules/track";
import type { OrientationRule, ProgrammeCatalog } from "../rules/types";
import { compareSemesters, type SemesterName } from "../semester/semesterName";
import { nthStudySemester } from "../semester/studySemesters";

/** Null where no retake is left, where the rules give no semester, or once the semester the module had to be passed in is over. */
export function latestRetake(
  { catalog, calendar, profile }: Pick<StudyData, "catalog" | "calendar" | "profile">,
  code: ModuleCode,
  failedIn: SemesterName,
  today: IsoDate,
): SemesterName | null {
  const procedure = moduleProcedureOf(catalog, code);
  const latest = procedure && retakeDeadline(procedure, failedIn);
  const rule = orientationRuleOf(trackRules(catalog, profile.track), code);
  if (!latest || !rule || !needed(catalog, rule, code)) return latest;
  const last = nthStudySemester(profile, calendar, today, rule.deadlineStudySemester).name;
  if (compareSemesters(last, failedIn) < 0) return null;
  return compareSemesters(last, latest) < 0 ? last : latest;
}

/** Whether the rule can't be met without the module; one of several to choose from may be repeated later than the deadline. */
function needed(catalog: ProgrammeCatalog, rule: OrientationRule, code: ModuleCode): boolean {
  const others = (codes: readonly ModuleCode[]) =>
    catalog.modules.filter((m) => m.code !== code && codes.includes(m.code)).reduce((sum, m) => sum + m.ects, 0);
  return [rule, ...(rule.groups ?? [])].some((group) => others(group.modules) < group.requiredEcts);
}
