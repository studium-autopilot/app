/**
 * What Alma's page "Belegungen" (`EnrollmentCheck`, read once a day) says about an exam of Prüfungen. An exam with a date carries
 * it itself (`StudyEvent.alma`, `almaStatus`: `withAlmaExams`); a module still without one is matched by a day in its exam period.
 * "Not registered" only where the page can't hold the exam's registration elsewhere: every entry names another module and there is
 * no unit the app doesn't know. Everything else says nothing. What no shown exam carries in full is an item to open in Alma
 * (`almaLeftOver`), so nothing on the page gets lost. The same page tells the session sheet which Alma courses are only bookmarked
 * (`almaBookmarked`). An entry names its module by the student's catalog (`entryModule`).
 */
import {
  semesterOfDate,
  type CourseSeries,
  type Exam,
  type ExamOverview,
  type ExamPeriod,
  type IsoDate,
  type ModuleCode,
  type ProgrammeCatalog,
  type SemesterName,
  type StudyEvent,
} from "@studium-autopilot/core";
import type { AlmaExamEntry } from "@studium-autopilot/uni";
import { entryKey, entryModule } from "../../services/almaExams";
import type { EnrollmentCheck } from "../../state/connections";

export type AlmaExamState =
  /** "zugelassen" or "angemeldet". */
  | { kind: "registered"; on: IsoDate }
  /** Another status, as Alma words it ("nicht zugelassen"). */
  | { kind: "status"; text: string; on: IsoDate }
  /** Alma lists nothing for the module in that semester. */
  | { kind: "absent"; on: IsoDate };

/** An exam of Prüfungen as Alma's page can name it: its module, semester and exam period; no `event` while its date is to follow. */
export interface AlmaTarget {
  code: ModuleCode;
  semester: SemesterName;
  period: Pick<ExamPeriod, "start" | "end"> | null;
  event?: StudyEvent;
}

export interface AlmaLeftOver {
  /** Alma's title of the exam, or a unit's caption. */
  title: string;
  /** Alma's word for the status; null for a unit the app doesn't know. */
  status: string | null;
  dates: readonly IsoDate[];
}

/** An exam's target, in its period where it has one; null for an interim test or an exam of no module. */
export function examTarget(exam: Exam, period: ExamPeriod | null): AlmaTarget | null {
  const { interimTest, moduleCode: code, date, event } = exam;
  if (interimTest || code === undefined) return null;
  return { code, semester: period?.semester ?? semesterOfDate(date), period, event };
}

/** The exams Prüfungen lists with what Alma says: not the other sitting's, nor a module still without a date. */
export const shownExams = (overview: ExamOverview, past: readonly Exam[]): readonly Exam[] => [
  ...overview.periods.flatMap((entry) => entry.exams),
  ...overview.outsidePeriods,
  ...past,
];

/** What Alma's page says about a module of this semester without a date, whatever day it names; else null. */
export function almaModuleState(
  code: ModuleCode,
  enrollments: EnrollmentCheck | null,
  catalog: ProgrammeCatalog,
  today: IsoDate,
): AlmaExamState | null {
  if (!enrollments) return null;
  const { on, semester, exams = [] } = enrollments;
  const entries = exams.filter(
    (e) => (e.semester ?? semester) === semesterOfDate(today) && entryModule(e, catalog) === code,
  );
  return stateOfEntries(entries, on);
}

/** A registration counts before another status: a module refused once can be registered anew. */
function stateOfEntries(entries: readonly AlmaExamEntry[], on: IsoDate): AlmaExamState | null {
  const entry = entries.find((e) => e.status !== "other") ?? entries[0];
  if (!entry) return null;
  return entry.status === "other" ? { kind: "status", text: entry.statusText, on } : { kind: "registered", on };
}

/** Registered as Alma says, which wins over the student's tick (`own`); the tick counts where Alma says nothing. */
export const registeredBy = (alma: AlmaExamState | null, own: boolean): boolean =>
  alma?.kind === "registered" || (own && alma?.kind !== "status");

/** What the exam itself carries of Alma's page. */
export function carriedState({ alma, almaStatus }: StudyEvent): AlmaExamState | null {
  if (alma) return { kind: "registered", on: alma.on };
  return almaStatus ? { kind: "status", text: almaStatus.text, on: almaStatus.on } : null;
}

export function almaExamState(
  target: AlmaTarget,
  enrollments: EnrollmentCheck | null,
  catalog: ProgrammeCatalog,
): AlmaExamState | null {
  const carried = target.event && carriedState(target.event);
  if (carried || !enrollments) return carried ?? null;
  const { on, semester, exams = [] } = enrollments;
  const { code: module, period } = target;
  if (!target.event && period) {
    const inPeriod = exams.filter(
      (e) =>
        entryModule(e, catalog) === module &&
        (e.semester ?? semester) === target.semester &&
        e.dates.some((day) => day >= period.start && day <= period.end),
    );
    if (inPeriod.length) return stateOfEntries(inPeriod, on);
  }
  if (semester !== target.semester) return null;
  if (enrollments.state === "none") return { kind: "absent", on };
  if (enrollments.state !== "entries") return null;
  const elsewhere =
    !enrollments.others?.length &&
    exams.every((e) => {
      const code = entryModule(e, catalog);
      return code !== null && code !== target.code;
    });
  return elsewhere ? { kind: "absent", on } : null;
}

/**
 * An Alma timetable course is only bookmarked ("vorgemerkt") while the page holds no course of its semester: it listed nothing,
 * or exam registrations alone. A unit the app doesn't model may be the course's own enrollment, so with one it says nothing.
 */
export function almaBookmarked(
  series: Pick<CourseSeries, "source" | "semester">,
  enrollments: EnrollmentCheck | null,
): boolean {
  if (series.source !== "alma" || !enrollments || enrollments.semester !== series.semester) return false;
  return enrollments.state === "none" || (enrollments.state === "entries" && !enrollments.others?.length);
}

/** The page's entries no exam of Prüfungen carries in full, each of its days on the exam's, and the units the app doesn't model. */
export function almaLeftOver(shown: readonly Exam[], enrollments: EnrollmentCheck | null): AlmaLeftOver[] {
  if (enrollments?.state !== "entries") return [];
  const carries = ({ event }: Exam, entry: AlmaExamEntry) =>
    (event.alma ?? event.almaStatus)?.entry === entryKey(entry, enrollments.semester) &&
    entry.dates.length > 0 &&
    entry.dates.every((day) => day === event.start);
  const exams = (enrollments.exams ?? []).filter((entry) => !shown.some((exam) => carries(exam, entry)));
  return [
    ...exams.map((e) => ({ title: e.title, status: e.statusText, dates: [...new Set(e.dates)] })),
    ...(enrollments.others ?? []).map((o) => ({ title: o.title, status: null, dates: [] })),
  ];
}
