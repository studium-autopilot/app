/**
 * The checklist's "in Alma angemeldet" (Prüfungen, while a registration window is coming up or open): the student says they
 * registered for this exam in Alma where the app can't read Alma's page "Belegungen", and the module's status says it everywhere ("angemeldet" on Prüfungen, Heute, the module page and Termine). The app registers no one;
 * the switch only records what the student did. It writes the module's existing fields (status, attempt, sitting), nothing new.
 */
import {
  allExams,
  examFrom,
  moduleProcedureOf,
  notStudentsExam,
  stateOf,
  type ExamSitting,
  type IsoDate,
  type ModuleCode,
  type ModuleState,
  type ModuleStatus,
  type StudyData,
  type StudyEvent,
  type WithdrawalDay,
} from "@studium-autopilot/core";
import { withdrawDay } from "./withdrawal";

export type ModulePatch = Partial<Omit<ModuleState, "code">>;

/** Without a general part a module's exam has three attempts (the module page's "Versuch" offers 1–3). */
const ATTEMPTS = 3;

export interface AlmaRegistration {
  code: ModuleCode;
  sitting: ExamSitting;
  /** The student said they registered for this exam: the module is "angemeldet" for this exam's sitting. */
  on: boolean;
  /** The module's status now, which the switch changes. */
  status: ModuleStatus;
  /** While registered and before the exam: the last day to withdraw without a reason, where the rules give one for the date. */
  withdrawBy: WithdrawalDay | null;
  /** The module has a Haupttermin exam still ahead, which a Nachholtermin as its sitting would hide (`withdrawPatch`). */
  mainExamAhead: boolean;
}

/**
 * Whether the checklist offers the switch for an exam: an exam of a module (not an exam period, not an interim test, which the module's
 * registration doesn't cover) that is still ahead and not ticked as written, of the student's own (not another cohort's of a module
 * done, `notStudentsExam`, nor one of a passed or recognised module); an estimated or unofficial date too, since Alma registers
 * for the module's exam, whatever its date. A failed last attempt (its part's rules) has no retake to register for.
 */
export function almaRegistration(event: StudyEvent, study: StudyData, today: IsoDate): AlmaRegistration | null {
  if (event.category !== "exam" || event.interimTest || event.moduleCode === undefined) return null;
  if (event.end !== undefined && event.end > event.start) return null;
  const exam = examFrom(event, study, today);
  if (!exam.open || notStudentsExam(exam, study, today)) return null;
  const code = event.moduleCode;
  const state = stateOf(study.modules, code);
  const status = state?.status ?? "open";
  // The module's part's rules: in a degree made of parts each part has its own general part (two attempts or three).
  const procedure = moduleProcedureOf(study.catalog, code);
  const attempts = procedure ? procedure.retake.maxAttempts : ATTEMPTS;
  if (status === "failed" && attempts !== null && (state?.attempt ?? 1) >= attempts) return null;
  const on = isRegisteredFor(state, exam.sitting);
  const withdrawBy = withdrawDay(procedure, study.catalog, exam, on, today);
  return { code, sitting: exam.sitting, on, status, withdrawBy, mainExamAhead: mainExamAhead(study, code, today) };
}

/** The module has a Haupttermin exam of the student's still ahead (a Nachholtermin as its sitting would hide it). */
export function mainExamAhead(study: StudyData, code: ModuleCode, today: IsoDate): boolean {
  return allExams(study, today).some(
    (exam) =>
      exam.moduleCode === code &&
      exam.sitting === "main" &&
      !exam.interimTest &&
      exam.open &&
      !notStudentsExam(exam, study, today),
  );
}

export function isRegisteredFor(state: ModuleState | undefined, sitting: ExamSitting): boolean {
  return state?.status === "registered" && (state.examSitting ?? "main") === sitting;
}

/**
 * Switching on: "angemeldet" for this exam's sitting. A failed module's registration is its next attempt (the module page's
 * "Versuch" of a registered module is the attempt it is registered for, of a failed one the attempt that failed), so switching
 * off can tell the retake from a first try. A Nachholtermin becomes the module's sitting, as Prüfungen lists only that one.
 */
export function registerPatch(state: ModuleState | undefined, sitting: ExamSitting): ModulePatch {
  const patch: ModulePatch = { status: "registered" };
  if (state?.status === "failed") patch.attempt = (state.attempt ?? 1) + 1;
  if ((state?.examSitting ?? "main") !== sitting) patch.examSitting = sitting === "resit" ? "resit" : undefined;
  return patch;
}

/**
 * Switching off restores what the module was before the switch went on, when that happened on this visit of the page (`before`:
 * a tap by mistake leaves no trace, and a registration for the other sitting comes back); otherwise a later attempt goes back to
 * the attempt before it failed, and a first one to "läuft": the exam is this semester's, so its module runs. Only a registered
 * module changes: a passed, failed or recognised one is never touched (the switch doesn't show "on" for them).
 * Without `before` the app can't tell whether the switch or the student chose a Nachholtermin, so the sitting is judged by what it
 * shows: while the module's Haupttermin exam is still ahead (`mainExamAhead`), a Nachholtermin would hide it from Prüfungen, so
 * the Haupttermin comes back; once it has passed, the Nachholtermin stays, the one exam left to take.
 */
export function withdrawPatch(
  state: ModuleState | undefined,
  before: ModuleState | undefined,
  mainExamAhead: boolean,
): ModulePatch | null {
  if (state?.status !== "registered") return null;
  if (before && before.code === state.code) {
    return { status: before.status, attempt: before.attempt, examSitting: before.examSitting };
  }
  const attempt = state.attempt ?? 1;
  const patch: ModulePatch = attempt >= 2 ? { status: "failed", attempt: attempt - 1 } : { status: "running" };
  if (state.examSitting === "resit" && mainExamAhead) patch.examSitting = undefined;
  return patch;
}
