/**
 * The modules a Nachholtermin is for although it lists no exam of theirs yet: one failed in its semester's Haupttermin with an
 * attempt left, and one whose sitting the student set to the Nachholtermin. A Nachholtermin always needs its own registration
 * (BRPO/MRPO § 26 Abs. 1: „Für jede Wiederholungsprüfung ist eine eigene Anmeldung erforderlich"), so Prüfungen lists them in
 * its card even before the date is published (audit 05.12.: a failed B180 stood under "Termin folgt" without a word about it).
 */
import type { ModuleCode } from "../../moduleCode";
import type { IsoDate } from "../../time/isoDate";
import type { StudyData } from "../data";
import { examSemester, type Exam } from "../exams/exams";
import { moduleProcedureOf } from "../regulations/partRules";
import { isDone, stateOf, type ModuleState } from "../plan/status";
import type { ProgrammeCatalog } from "../rules/types";
import type { ExamPeriod } from "../semester/calendar";

/** Without a general part the module page's "Versuch" offers three. In a degree made of parts each module's part sets its own. */
const ATTEMPTS = 3;

/** True when a failed module has used its last exam attempt under its (part's) exam rules. */
export function attemptsExhausted(
  catalog: ProgrammeCatalog,
  code: ModuleCode,
  state: ModuleState | undefined,
): boolean {
  if (state?.status !== "failed") return false;
  const maxAttempts = moduleProcedureOf(catalog, code)?.retake.maxAttempts;
  if (maxAttempts === null) return false;
  return (state.attempt ?? 1) >= (maxAttempts ?? ATTEMPTS);
}

/**
 * `exams`: the student's exams in their chosen sitting; `inPeriod`: those of this period; `thisSemester`: the modules of the
 * current semester, for a sitting the student chose (a choice kept from another semester names no exam of this one).
 */
export function resitDue(
  data: StudyData,
  period: ExamPeriod,
  exams: readonly Exam[],
  inPeriod: readonly Exam[],
  thisSemester: ReadonlySet<ModuleCode>,
  today: IsoDate,
): ModuleCode[] {
  if (period.sitting !== "resit") return [];
  const due: ModuleCode[] = [];
  for (const module of data.catalog.modules) {
    const code = module.code;
    const state = stateOf(data.modules, code);
    if (!state || isDone(state.status) || inPeriod.some((exam) => exam.moduleCode === code && !exam.interimTest))
      continue;
    if (attemptsExhausted(data.catalog, code, state)) continue;
    const chosen = state.examSitting === "resit" && thisSemester.has(code);
    const failedHere =
      state.status === "failed" &&
      exams.some(
        (exam) =>
          exam.moduleCode === code &&
          !exam.interimTest &&
          exam.sitting === "main" &&
          exam.date < today &&
          examSemester(exam, data.calendar) === period.semester,
      );
    if (chosen || failedHere) due.push(code);
  }
  return due;
}
