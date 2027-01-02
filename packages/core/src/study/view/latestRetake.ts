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

/**
 * Null where no retake is left, where the rules give no semester, or once the semester the module had to be passed in is over. Also
 * where it would be a leave semester of the student's: they take no exams in it and it is no study semester (ZIO § 14 Abs. 4), but
 * no ordinance says how leave moves "im darauf folgenden Semester", so the app neither names it as the last chance nor a later one.
 * And where the ordinance leaves open which of two rules is the module's (`open`): only a semester both allow is certain.
 */
export function latestRetake(
  { catalog, calendar, profile }: Pick<StudyData, "catalog" | "calendar" | "profile">,
  code: ModuleCode,
  failedIn: SemesterName,
  today: IsoDate,
): SemesterName | null {
  const procedure = moduleProcedureOf(catalog, code);
  const own = procedure && retakeDeadline(procedure, failedIn);
  const rule = orientationRuleOf(trackRules(catalog, profile.track), code);
  if (!own) return null;
  const last = rule && nthStudySemester(profile, calendar, today, rule.deadlineStudySemester).name;
  let latest = own;
  if (rule && last && compareSemesters(last, own) < 0) {
    if (needed(catalog, rule, code)) {
      if (compareSemesters(last, failedIn) < 0) return null;
      latest = last;
    } else if (procedure.retake.open) return null;
  }
  return profile.leaveSemesters.includes(latest) ? null : latest;
}

/** Whether the rule can't be met without the module; one of several to choose from may be repeated later than the deadline. */
function needed(catalog: ProgrammeCatalog, rule: OrientationRule, code: ModuleCode): boolean {
  const others = (codes: readonly ModuleCode[]) =>
    catalog.modules.filter((m) => m.code !== code && codes.includes(m.code)).reduce((sum, m) => sum + m.ects, 0);
  return [rule, ...(rule.groups ?? [])].some((group) => others(group.modules) < group.requiredEcts);
}
