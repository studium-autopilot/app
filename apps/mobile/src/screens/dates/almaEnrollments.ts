/**
 * What Alma's page "Belegungen" (`EnrollmentCheck`, read once a day) says about an exam of Prüfungen. An entry applies to an exam
 * of its module in its semester whose day Alma lists, or whose exam period holds a day Alma lists (a date still to follow, or one
 * the central data has otherwise). "Not registered" only where the page can't hold the exam's registration elsewhere: every
 * entry names another module and there is no unit the app doesn't know. Everything else says nothing, and what no exam takes
 * shows as an item to open in Alma (`almaLeftOver`), so nothing on the page gets lost. The same page tells the session sheet
 * which Alma courses are only bookmarked (`almaBookmarked`). An entry names its module by the student's catalog (`entryModule`).
 */
import {
  catalogModuleInText,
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
}

export interface AlmaLeftOver {
  /** Alma's title of the exam, or a unit's caption. */
  title: string;
  /** Alma's word for the status; null for a unit the app doesn't know. */
  status: string | null;
  date: IsoDate | null;
}

/** An exam's target, in its period where it has one; null for an interim test or an exam of no module. */
export function examTarget(exam: Exam, period: ExamPeriod | null): AlmaTarget | null {
  if (exam.interimTest || exam.moduleCode === undefined) return null;
  return { code: exam.moduleCode, semester: period?.semester ?? semesterOfDate(exam.date), date: exam.date, period };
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

/** Alma's page of the current semester lists the module, under whatever status or day. */
export function almaLists(
  code: ModuleCode,
  enrollments: EnrollmentCheck | null,
  catalog: ProgrammeCatalog,
  today: IsoDate,
): boolean {
  if (enrollments?.state !== "entries" || enrollments.semester !== semesterOfDate(today)) return false;
  const { semester, exams = [] } = enrollments;
  return exams.some((e) => (e.semester ?? semester) === semester && entryModule(e, catalog) === code);
}

export interface UndatedModules {
  /** "Termin folgt": the exam gets a date, the student registered, or Alma lists the module whatever its form of assessment. */
  toFollow: readonly ModuleCode[];
  /** Examined without an exam date (Hausarbeit, portfolio), or not at all. */
  withoutDate: readonly ModuleCode[];
}

/** The modules of `ExamOverview.undated` as Prüfungen groups them. */
export function undatedModules(
  overview: ExamOverview,
  enrollments: EnrollmentCheck | null,
  catalog: ProgrammeCatalog,
  today: IsoDate,
): UndatedModules {
  const waits = (code: ModuleCode) =>
    overview.dateToFollow.includes(code) || almaLists(code, enrollments, catalog, today);
  return {
    toFollow: overview.undated.filter(waits),
    withoutDate: overview.undated.filter((code) => !waits(code)),
  };
}

export function almaExamState(
  target: AlmaTarget,
  enrollments: EnrollmentCheck | null,
  catalog: ProgrammeCatalog,
): AlmaExamState | null {
  if (!enrollments || enrollments.semester === null || enrollments.semester !== target.semester) return null;
  const { on, semester } = enrollments;
  if (enrollments.state === "none") return { kind: "absent", on };
  if (enrollments.state !== "entries") return null;
  const exams = enrollments.exams ?? [];
  const entry = exams.find((e) => applies(e, target, semester, catalog));
  if (entry)
    return entry.status === "other" ? { kind: "status", text: entry.statusText, on } : { kind: "registered", on };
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
  const exams = (enrollments.exams ?? []).filter(
    (e) => semester === null || !targets.some((t) => applies(e, t, semester, catalog)),
  );
  return [
    ...exams.map((e) => ({ title: e.title, status: e.statusText, date: e.dates[0] ?? null })),
    ...(enrollments.others ?? []).map((o) => ({ title: o.title, status: null, date: null })),
  ];
}

/**
 * The module an entry names for the student: the first code of their catalog in its title, also a generic one (OC1) or a printed
 * one (M13 for PIR-M13) that the page's reader can't know without the catalog; else the reader's first distinctive code.
 */
function entryModule(entry: AlmaExamEntry, catalog: ProgrammeCatalog): ModuleCode | null {
  return catalogModuleInText(catalog, entry.title)?.code ?? entry.moduleCode;
}

function applies(entry: AlmaExamEntry, target: AlmaTarget, page: SemesterName, catalog: ProgrammeCatalog): boolean {
  if (entryModule(entry, catalog) !== target.code || (entry.semester ?? page) !== target.semester) return false;
  const { period } = target;
  return entry.dates.some(
    (day) => day === target.date || (period !== null && day >= period.start && day <= period.end),
  );
}
