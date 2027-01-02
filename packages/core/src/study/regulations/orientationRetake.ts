/**
 * How the exams of an Orientierungsprüfung are repeated where the ordinance sets them apart from the programme's other exams: for
 * a programme under a general part from before the Rahmenordnungen, which all have no grace weeks and let no passed exam be
 * repeated. Each programme gives its own modules, numbers and paragraphs.
 */
import type { ModuleCode } from "../../moduleCode";
import type { OrientationRetake, RuleSource } from "./types";

type Repeat = Pick<OrientationRetake, "maxAttempts" | "withinSemesters" | "wording">;

/** "Die Prüfungsleistungen können einmal im darauf folgenden Semester wiederholt werden." */
export const ONCE_NEXT_SEMESTER: Repeat = { maxAttempts: 2, withinSemesters: [1] };

export const orientationRetake = (
  modules: readonly ModuleCode[],
  repeat: Repeat,
  sources: readonly RuleSource[],
): OrientationRetake => ({ modules, ...repeat, graceWeeks: null, passedRepeatable: false, sources });
