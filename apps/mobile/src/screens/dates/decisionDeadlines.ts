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
  daysBetween,
  type Exam,
  type ExamOverview,
  type ExamProcedure,
  type IsoDate,
  type Registration,
} from "@studium-autopilot/core";

export type DecisionDeadline =
  | { kind: "registration"; date: IsoDate; window: Registration; sitting: "main" | "resit" | null; exam: Exam | null }
  | { kind: "withdrawal"; date: IsoDate; exam: Exam }
  | { kind: "disadvantage"; date: IsoDate; exam: Exam; weeks: number };

export interface DeadlineInput {
  overview: ExamOverview;
  /** Every exam the data holds, past and done ones too (`allExams`): the overview no longer has a Staatsprüfung's written papers once they are over. */
  exams: readonly Exam[];
  /** The exam rules of the exam's module: its part's in a degree made of parts (`moduleProcedureOf`). */
  procedureOf: (exam: Exam) => ExamProcedure | null;
  today: IsoDate;
  /** Whether the student said they registered for the exam (module "angemeldet"). */
  registered: (exam: Exam) => boolean;
  /** The last day to withdraw from the exam, null where there is none (`withdrawDay`). */
  withdrawBy: (exam: Exam) => IsoDate | null;
}

/**
 * A Staatsprüfung opens every March and September, and its oral part ends before the next one opens (Landesjustizprüfungsamt): what
 * lies fewer days after its first paper is a later part of the same one.
 */
const SITTING_DAYS = 170;

/** The first day of the Staatsprüfung that `day` belongs to, among all its `days`. */
function sittingStart(days: readonly IsoDate[], day: IsoDate): IsoDate {
  const upTo = [...days, day].filter((d) => d <= day).sort();
  return upTo.reduce((first, d) => (daysBetween(first, d) < SITTING_DAYS ? first : d));
}

const lastDay = (window: Registration): IsoDate | undefined => window.closes ?? window.until;

export function decisionDeadlines({
  overview,
  exams: all,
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
    const day = withdrawBy(exam);
    if (day) out.push({ kind: "withdrawal", date: day, exam });
  }
  // The next exam whose application day is still ahead: for one closer than that, the "soll" has passed. Each exam by its own
  // general part's weeks, where it dates the application.
  const applications = exams.flatMap((exam) => {
    const rule = procedureOf(exam)?.disadvantage;
    const own = exam.moduleCode ? rule?.weeksBeforeOf?.[exam.moduleCode] : undefined;
    // A state exam's papers and its oral part are one exam: the weeks count from its first day, never again from a later one.
    const days = all.filter((e) => e.moduleCode === exam.moduleCode).map((e) => e.date);
    if (own !== undefined && sittingStart(days, exam.date) < exam.date) return [];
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
