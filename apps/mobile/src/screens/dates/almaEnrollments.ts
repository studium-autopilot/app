/**
 * What Alma's page "Belegungen" (`EnrollmentCheck`, read once a day) says about an exam of Prüfungen. An entry applies to an exam
 * of its module in its semester whose day Alma lists, or whose exam period holds a day Alma lists (a date still to follow, or one
 * the central data has otherwise). "Not registered" only where the page can't hold the exam's registration elsewhere: every
 * entry names another module and there is no unit the app doesn't know. Everything else says nothing, and what no exam takes
 * shows as an item to open in Alma (`almaLeftOver`), so nothing on the page gets lost. The same page tells the session sheet
 * which Alma courses are only bookmarked (`almaBookmarked`). An entry names its module by the student's catalog (`entryModule`).
 * An exam that has its day from this page (`almaExams`) is registered as its entry says.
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
} from "@studium-autopilot/core";
import type { AlmaExamEntry } from "@studium-autopilot/uni";
import { entryModule } from "../../services/almaExams";
import type { EnrollmentCheck } from "../../state/connections";

export type AlmaExamState =
  /** "zugelassen" or "angemeldet". */
  | { kind: "registered"; on: IsoDate }
  /** Another status, as Alma words it ("nicht zugelassen"). */
  | { kind: "status"; text: string; on: IsoDate }
  /** Alma lists nothing for the module in that semester. */
  | { kind: "absent"; on: IsoDate };

/** An exam of Prüfungen as Alma's page can name it: its module, semester, day (null while to follow) and exam period. */
export interface AlmaTarget {
  code: ModuleCode;
  semester: SemesterName;
  date: IsoDate | null;
  period: Pick<ExamPeriod, "start" | "end"> | null;
  /** The exam's day is the page's own: the student is registered, as read on that day. */
  registeredOn?: IsoDate;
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
  if (exam.interimTest || exam.moduleCode === undefined) return null;
  const { moduleCode: code, date, event } = exam;
  if (event.source === "alma")
    return {
      code,
      semester: event.semester ?? semesterOfDate(date),
      date,
      period: null,
      registeredOn: event.checkedOn,
    };
  return { code, semester: period?.semester ?? semesterOfDate(date), date, period };
}

/**
 * Every exam and module still without a date whose row on Prüfungen shows what Alma says, for `almaLeftOver`: the exams of the
 * periods, "Demnächst" and "Vergangen", a period's modules due there and the undated ones (`almaRegisteredIn`). Not the other
 * sitting's exams, which no row lists with a state: Alma's entry for one shows as an item.
 */
export function seasonTargets(overview: ExamOverview, past: readonly Exam[]): AlmaTarget[] {
  const targets: (AlmaTarget | null)[] = [];
  for (const entry of overview.periods) {
    targets.push(...entry.exams.map((e) => examTarget(e, entry.period)));
    const undated = entry.period.sitting === "main" ? [...entry.due, ...overview.undated] : entry.due;
    targets.push(
      ...undated.map((code) => ({ code, semester: entry.period.semester, date: null, period: entry.period })),
    );
  }
  targets.push(...[...overview.outsidePeriods, ...past].map((e) => examTarget(e, null)));
  return targets.filter((t): t is AlmaTarget => t !== null);
}

/** Alma lists a module still without a date as registered in the period: a day of its entry falls in the period. */
export function almaRegisteredIn(
  code: ModuleCode,
  period: ExamPeriod,
  enrollments: EnrollmentCheck | null,
  catalog: ProgrammeCatalog,
): boolean {
  return (
    almaExamState({ code, semester: period.semester, date: null, period }, enrollments, catalog)?.kind === "registered"
  );
}

/** What Alma's page of the current semester says about a module examined without an exam date, whatever day it names; else null. */
export function almaModuleState(
  code: ModuleCode,
  enrollments: EnrollmentCheck | null,
  catalog: ProgrammeCatalog,
  today: IsoDate,
): AlmaExamState | null {
  if (enrollments?.state !== "entries" || enrollments.semester !== semesterOfDate(today)) return null;
  const { semester, exams = [] } = enrollments;
  const entry = exams.find((e) => (e.semester ?? semester) === semester && entryModule(e, catalog) === code);
  return entry ? stateOfEntry(entry, enrollments.on) : null;
}

const stateOfEntry = (entry: AlmaExamEntry, on: IsoDate): AlmaExamState =>
  entry.status === "other" ? { kind: "status", text: entry.statusText, on } : { kind: "registered", on };

export function almaExamState(
  target: AlmaTarget,
  enrollments: EnrollmentCheck | null,
  catalog: ProgrammeCatalog,
): AlmaExamState | null {
  if (target.registeredOn) return { kind: "registered", on: target.registeredOn };
  if (!enrollments || enrollments.semester === null || enrollments.semester !== target.semester) return null;
  const { on, semester } = enrollments;
  if (enrollments.state === "none") return { kind: "absent", on };
  if (enrollments.state !== "entries") return null;
  const exams = enrollments.exams ?? [];
  const entry = exams.find((e) => applies(e, target, semester, catalog));
  if (entry) return stateOfEntry(entry, on);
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

/** The page's entries no exam of Prüfungen takes, and the units the app doesn't model. */
export function almaLeftOver(
  targets: readonly AlmaTarget[],
  enrollments: EnrollmentCheck | null,
  catalog: ProgrammeCatalog,
): AlmaLeftOver[] {
  if (enrollments?.state !== "entries") return [];
  const { semester } = enrollments;
  const exams = (enrollments.exams ?? []).filter((e) => !targets.some((t) => applies(e, t, semester, catalog)));
  return [
    ...exams.map((e) => ({ title: e.title, status: e.statusText, dates: [...new Set(e.dates)] })),
    ...(enrollments.others ?? []).map((o) => ({ title: o.title, status: null, dates: [] })),
  ];
}

function applies(
  entry: AlmaExamEntry,
  target: AlmaTarget,
  page: SemesterName | null,
  catalog: ProgrammeCatalog,
): boolean {
  if (entryModule(entry, catalog) !== target.code || (entry.semester ?? page) !== target.semester) return false;
  const { period } = target;
  return entry.dates.some(
    (day) => day === target.date || (period !== null && day >= period.start && day <= period.end),
  );
}
