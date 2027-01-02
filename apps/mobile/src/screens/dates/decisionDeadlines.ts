/**
 * Prüfungen' "Fristen": every dated decision of the season in one place and in date order (Philip, 05.12.: "which at which Date
 * and until when you have to decide"): the last day of each shown period's registration and of an exam's own window the student
 * still needs, the last day to withdraw from each registered exam, and the Nachteilsausgleich's application where the general
 * part dates it (BRPO/KRPO/MRPO § 18 Abs. 3: "soll spätestens vier Wochen vor der betreffenden Prüfung"), for the next exam
 * it is still ahead for.
 * Only days from today on.
 */
import {
  addDays,
  type Exam,
  type ExamOverview,
  type ExamProcedure,
  type IsoDate,
  type Registration,
  type WithdrawalDay,
} from "@studium-autopilot/core";

export type DecisionDeadline =
  | { kind: "registration"; date: IsoDate; window: Registration; sitting: "main" | "resit" | null; exam: Exam | null }
  | { kind: "withdrawal"; date: IsoDate; exam: Exam; by: WithdrawalDay }
  | { kind: "disadvantage"; date: IsoDate; exam: Exam; weeks: number };

export interface DeadlineInput {
  overview: ExamOverview;
  /** The exam rules of the exam's module: its part's in a degree made of parts (`moduleProcedureOf`). */
  procedureOf: (exam: Exam) => ExamProcedure | null;
  today: IsoDate;
  /** Whether the student said they registered for the exam (module "angemeldet"). */
  registered: (exam: Exam) => boolean;
  /** The last day to withdraw from the exam, null where there is none (`withdrawDay`). */
  withdrawBy: (exam: Exam) => WithdrawalDay | null;
}

/** A Staatsprüfung's papers are written at the start of March or September; its oral part follows from June or January (Landesjustizprüfungsamt). */
const WRITTEN_MONTH = /-(03|09)-/;

const lastDay = (window: Registration): IsoDate | undefined => window.closes ?? window.until;

export function decisionDeadlines({
  overview,
  procedureOf,
  today,
  registered,
  withdrawBy,
}: DeadlineInput): DecisionDeadline[] {
  const out: DecisionDeadline[] = [];
  const periodWindows = new Set<Registration>();
  for (const entry of overview.periods) {
    const window = entry.registration;
    const day = window && lastDay(window);
    if (!window || !day || day < today) continue;
    periodWindows.add(window);
    out.push({ kind: "registration", date: day, window, sitting: entry.period.sitting, exam: null });
  }
  const exams = [...overview.outsidePeriods, ...overview.periods.flatMap((p) => p.exams)].filter(
    (e) => e.open && !e.interimTest && e.moduleCode,
  );
  const ownWindows = new Set<Registration>();
  for (const exam of exams) {
    const window = overview.registrationOf[exam.event.id];
    const day = window && lastDay(window);
    if (!window || !day || day < today || periodWindows.has(window) || ownWindows.has(window) || registered(exam))
      continue;
    ownWindows.add(window);
    out.push({ kind: "registration", date: day, window, sitting: null, exam });
  }
  for (const exam of exams) {
    const by = withdrawBy(exam);
    if (by) out.push({ kind: "withdrawal", date: by.day, exam, by });
  }
  // The next exam whose application day is still ahead: for one closer than that, the "soll" has passed. Each exam by its own
  // general part's weeks, where it dates the application.
  const applications = exams.flatMap((exam) => {
    const rule = procedureOf(exam)?.disadvantage;
    const own = exam.moduleCode ? rule?.weeksBeforeOf?.[exam.moduleCode] : undefined;
    // A state exam's papers are one exam: the weeks count from the first of them, never from the next one or the oral part.
    const paperBefore = (e: Exam) =>
      e.moduleCode === exam.moduleCode && e.date < exam.date && e.date.slice(0, 7) === exam.date.slice(0, 7);
    if (own !== undefined && (!WRITTEN_MONTH.test(exam.date) || exams.some(paperBefore))) return [];
    const weeks = own ?? rule?.weeksBefore;
    const date = weeks ? addDays(exam.date, -7 * weeks) : null;
    return weeks && date && !exam.estimated && date >= today
      ? [{ kind: "disadvantage" as const, date, exam, weeks }]
      : [];
  });
  const next = applications.sort((a, b) =>
    a.date < b.date ? -1 : a.date > b.date ? 1 : a.exam.date < b.exam.date ? -1 : a.exam.date > b.exam.date ? 1 : 0,
  )[0];
  if (next) out.push(next);
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}
