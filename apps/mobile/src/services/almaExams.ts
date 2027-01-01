/**
 * The exams of Alma's page "Belegungen" as dated exams: the student is registered and Alma names the day. They join the central,
 * ILIAS and own dates in `studyView`, so Prüfungen, Heute, Termine, the Lernplan, the reminders, the widgets and the connector
 * read them like any other exam. For most departments no other source has an exam's day.
 *
 * Only what Alma says for certain: a registration ("zugelassen", "angemeldet") with one day, of a module in the student's catalog,
 * for an exam: Alma can name a day for a Hausarbeit too. Its form decides that, and the catalog's where Alma names none. The same
 * exam from another source wins (also one it cancelled or the student hid) and carries the registration (`StudyEvent.alma`). An
 * entry that becomes no exam stays an item of Prüfungen (`almaLeftOver`).
 */
import {
  addDays,
  catalogModule,
  catalogModuleInText,
  daysBetween,
  mayHaveExamDate,
  namesExam,
  titleKey,
  type ExamPeriod,
  type IsoDate,
  type ModuleCode,
  type ProgrammeCatalog,
  type SemesterCalendar,
  type StudyEvent,
} from "@studium-autopilot/core";
import { ALMA_ORIGIN, ALMA_PATHS, type AlmaExamEntry } from "@studium-autopilot/uni";
import { moduleLabel } from "../screens/model/moduleNames";
import type { EnrollmentCheck, EnrollmentPage } from "../state/connections";

/**
 * Where no exam period tells two sittings apart, days this close are one: a date a chair moved or the student noted roughly. A
 * Nachholtermin follows its Haupttermin by more.
 */
const ONE_SITTING_DAYS = 21;

/**
 * The module an entry names for the student: the first code of their catalog in its title, also a generic one (OC1) or a printed
 * one (M13 for PIR-M13) that the page's reader can't know without the catalog; else the reader's first distinctive code.
 */
export function entryModule(entry: AlmaExamEntry, catalog: ProgrammeCatalog): ModuleCode | null {
  return catalogModuleInText(catalog, entry.title)?.code ?? entry.moduleCode;
}

/** `dates`, the student's from every other source, with Alma's exams. */
export function withAlmaExams(
  dates: readonly StudyEvent[],
  enrollments: EnrollmentCheck | null,
  catalog: ProgrammeCatalog,
  calendar: SemesterCalendar,
): readonly StudyEvent[] {
  if (!enrollments) return dates;
  const { examPeriods } = calendar;
  const listed = new Map<string, StudyEvent>();
  for (const page of [enrollments, ...(enrollments.earlier ?? [])]) {
    for (const entry of page.exams ?? []) {
      const exam = datedExam(entry, page, catalog, examPeriods);
      if (exam && !listed.has(exam.id)) listed.set(exam.id, exam);
    }
  }
  const exams = [...listed.values()];
  if (!exams.length) return dates;
  // The exams each date stands for. A module can have two in one sitting (one per lecture): a date on the day of one is that one,
  // and one on neither day is the nearest still without a date.
  const others = dates.filter(isExam);
  const standsFor = new Map(others.map((date) => [date, sameDay(date, exams)]));
  const exact = new Set([...standsFor.values()].flat());
  for (const date of others) {
    if (standsFor.get(date)?.length) continue;
    const apart = (exam: StudyEvent) => Math.abs(daysBetween(date.start, exam.start));
    const near = exams.filter((exam) => !exact.has(exam) && sameSitting(date, exam, examPeriods));
    standsFor.set(date, near.sort((a, b) => apart(a) - apart(b)).slice(0, 1));
  }
  const taken = new Set([...standsFor.values()].flat());
  const registered = dates.map((date) => {
    const alma = date.moduleCode === undefined ? undefined : standsFor.get(date)?.[0]?.alma;
    return alma ? { ...date, alma } : date;
  });
  return [...registered, ...exams.filter((exam) => !taken.has(exam))];
}

function datedExam(
  entry: AlmaExamEntry,
  page: Pick<EnrollmentPage, "on" | "semester">,
  catalog: ProgrammeCatalog,
  periods: readonly ExamPeriod[],
): StudyEvent | null {
  const [day, second] = new Set(entry.dates);
  const semester = entry.semester ?? page.semester;
  if (entry.status === "other" || day === undefined || second !== undefined || semester === null) return null;
  const code = entryModule(entry, catalog);
  const module = code === null ? undefined : catalogModule(catalog, code);
  if (!module) return null;
  const named = entry.form === undefined ? null : namesExam(entry.form);
  if (!(named ?? mayHaveExamDate(module.assessment))) return null;
  return {
    id: `alma:${semester}/${titleKey(entry.title)}/${day}`,
    source: "alma",
    title: `Prüfung ${moduleLabel(catalog, module.code)}`,
    // As Alma names it: which of a module's exams this is, once its row is opened.
    info: entry.title,
    category: "exam",
    start: day,
    alma: { on: page.on, semester, ...(entry.form === undefined ? {} : { form: entry.form }) },
    moduleCode: module.code,
    optional: false,
    estimated: false,
    resit: periodOf(day, periods)?.sitting === "resit",
    interimTest: false,
    cancelled: false,
    sourceUrl: ALMA_ORIGIN + ALMA_PATHS.enrollments,
    checkedOn: page.on,
  };
}

const periodOf = (day: IsoDate, periods: readonly ExamPeriod[]) =>
  periods.find((period) => period.start <= day && day <= period.end);

/** A single exam of another source; no interim test, which no registration in Alma covers. */
const isExam = (date: StudyEvent) =>
  date.category === "exam" && !date.interimTest && (date.end === undefined || date.end <= date.start);

/** The module's exams on that day; for the student's own date without a module the day's exam, where there is only one. */
function sameDay(date: StudyEvent, exams: readonly StudyEvent[]): readonly StudyEvent[] {
  const day = exams.filter((exam) => exam.start === date.start);
  if (date.moduleCode !== undefined) return day.filter((exam) => exam.moduleCode === date.moduleCode);
  return date.source === "own" && day.length === 1 ? day : [];
}

function sameSitting(date: StudyEvent, exam: StudyEvent, periods: readonly ExamPeriod[]): boolean {
  if (date.moduleCode !== exam.moduleCode) return false;
  const [one, other] = [periodOf(date.start, periods), periodOf(exam.start, periods)];
  if (one && other) return one === other;
  return addDays(date.start, -ONE_SITTING_DAYS) <= exam.start && exam.start <= addDays(date.start, ONE_SITTING_DAYS);
}
