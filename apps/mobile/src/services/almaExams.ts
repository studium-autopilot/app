/**
 * The exams of Alma's page "Belegungen" as dated exams: the student is registered and Alma names the day. They join the central,
 * ILIAS and own dates in `studyView`, so Prüfungen, Heute, Termine, the Lernplan, the reminders, the widgets and the connector
 * read them like any other exam. For most departments no other source has an exam's day.
 *
 * Only what Alma says for certain: a registration ("zugelassen", "angemeldet") with one day, of a module in the student's catalog,
 * for an exam: Alma can name a day for a Hausarbeit too. Its form decides that, and the catalog's where Alma names none.
 *
 * Each entry of the page is claimed by at most one date per source. The date that claims it stands for it (also one that is cancelled
 * or that the student hid) and carries what it says: the registration with its day and form (`StudyEvent.alma`), or another status
 * (`almaStatus`). A registration nothing claims is an exam of its own. An entry stays an item of Prüfungen (`almaLeftOver`) unless
 * an exam shown there carries all of it.
 */
import {
  catalogModule,
  catalogModuleInText,
  daysBetween,
  examDateSemester,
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

/** An entry of Alma's page with the page it stands on. */
interface Listed {
  entry: AlmaExamEntry;
  on: IsoDate;
  semester: EnrollmentPage["semester"];
  key: string;
  code: ModuleCode | null;
}

/** Names an entry of the page, for the exam that carries it (`StudyEvent.alma`). */
export const entryKey = ({ title, statusText, form, dates }: AlmaExamEntry): string =>
  JSON.stringify([title, statusText, form, dates]);

/** `dates`, the student's from every other source, with Alma's exams. */
export function withAlmaExams(
  dates: readonly StudyEvent[],
  enrollments: EnrollmentCheck | null,
  catalog: ProgrammeCatalog,
  calendar: SemesterCalendar,
): readonly StudyEvent[] {
  const entries: Listed[] = [];
  for (const page of enrollments ? [enrollments, ...(enrollments.earlier ?? [])] : []) {
    for (const entry of page.exams ?? []) {
      const key = entryKey(entry);
      const semester = entry.semester ?? page.semester;
      const its = { entry, on: page.on, semester, key, code: entryModule(entry, catalog) };
      // The same row read twice is one, by the reading that names its semester; without a day, two semesters are two exams.
      const seen = entries.findIndex(
        (one) =>
          one.key === key &&
          (entry.dates.length > 0 || one.semester === null || semester === null || one.semester === semester),
      );
      if (seen < 0) entries.push(its);
      else if (entries[seen]?.semester === null && semester !== null) entries[seen] = its;
    }
  }
  if (!entries.length) return dates;
  const exams = dates.filter(isExam);
  const claims = new Map(
    (["central", "own", "ilias"] as const).flatMap((source) => [
      ...claimed(
        exams.filter((date) => date.source === source),
        entries,
        catalog,
        calendar.examPeriods,
      ),
    ]),
  );
  for (const date of exams) {
    const refusal = claims.has(date) ? undefined : refusedWithoutDay(date, entries, calendar);
    if (refusal) claims.set(date, refusal);
  }
  const taken = new Set(claims.values());
  const own = new Map<string, StudyEvent>();
  for (const its of entries) {
    const exam = taken.has(its) ? null : datedExam(its, catalog, calendar.examPeriods);
    if (exam && !own.has(exam.id)) own.set(exam.id, exam);
  }
  const carrying = dates.map((date) => {
    const its = claims.get(date);
    return its ? { ...date, ...(its.code ? { moduleCode: its.code } : {}), ...says(its, date.start) } : date;
  });
  return [...carrying, ...own.values()];
}

/** The entry each date of one source stands for: the nearest pairs first, each date and each entry once. */
function claimed(
  dates: readonly StudyEvent[],
  entries: readonly Listed[],
  catalog: ProgrammeCatalog,
  periods: readonly ExamPeriod[],
): Map<StudyEvent, Listed> {
  const pairs = dates.flatMap((date) =>
    entries.filter((its) => standsFor(date, its, entries, catalog, periods)).map((its) => ({ date, its })),
  );
  const apart = ({ date, its }: (typeof pairs)[number]) => daysApart(date.start, nearestDay(its.entry, date.start)!);
  // A module refused once and registered anew for the same day is registered.
  const refused = ({ its }: (typeof pairs)[number]) => Number(its.entry.status === "other");
  pairs.sort((a, b) => apart(a) - apart(b) || refused(a) - refused(b));
  const claims = new Map<StudyEvent, Listed>();
  const taken = new Set<Listed>();
  for (const { date, its } of pairs) {
    if (claims.has(date) || taken.has(its)) continue;
    claims.set(date, its);
    taken.add(its);
  }
  return claims;
}

/** What a code can be written without ("GEO14"), except between two numbers ("14.1"): "GEO1" isn't GEO 14. */
const SEPARATOR = /(?<!\d)[^\p{L}\p{N}]+|[^\p{L}\p{N}]+(?![^\p{L}])/gu;

/** A word of an exam's title that names no subject. */
const EXAM_WORD = /^(?:mündliche|schriftliche|\p{L}*(?:klausur|prüfung)|in|im|zu|zur|zum|der|die|das|des|und|für|am)$/u;

/** A word of an exam's title, not as a piece of a longer number ("GEO 4", "GEO 1" in GEO 14); zeros may go before it ("MA 1" is MA-01). */
const wholeNumbers = (word: string) => new RegExp(String.raw`(?<![1-9]\d*(?=\d))${word}(?<!\d(?=\d))`, "u");

/**
 * Whether a date can be the exam of an entry: one of its module in the same sitting. The student's own date without a module is the
 * exam of the only module Alma lists that day, unless its title names something else ("Klausur Spanisch").
 */
function standsFor(
  date: StudyEvent,
  { entry, code }: Listed,
  entries: readonly Listed[],
  catalog: ProgrammeCatalog,
  periods: readonly ExamPeriod[],
): boolean {
  const day = nearestDay(entry, date.start);
  if (day === undefined || (entry.form !== undefined && namesExam(entry.form) === false)) return false;
  if (date.moduleCode !== undefined) return date.moduleCode === code && sameSitting(date.start, day, periods);
  const module = code === null ? undefined : catalogModule(catalog, code);
  if (date.source !== "own" || day !== date.start || !module) return false;
  const names = `${entry.title} ${module.title} ${module.titleEn}`.toLowerCase().replace(SEPARATOR, "");
  const words = date.title.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  return (
    entries.every((other) => other.code === code || !other.entry.dates.includes(day)) &&
    words.every((word) => EXAM_WORD.test(word) || wholeNumbers(word).test(names))
  );
}

/** A refusal Alma names no day for concerns each exam of its module in its semester that it doesn't list as registered. */
function refusedWithoutDay(
  date: StudyEvent,
  entries: readonly Listed[],
  calendar: SemesterCalendar,
): Listed | undefined {
  const semester = examDateSemester(date.start, date.resit ? "resit" : "main", calendar);
  const its = entries.filter((one) => one.code === date.moduleCode && one.semester === semester);
  return its.every(({ entry }) => entry.status === "other") ? its.find(({ entry }) => !entry.dates.length) : undefined;
}

/** What an exam on `start` carries of its entry; of several days the first, which the last day to withdraw counts from. */
function says({ entry, on, semester, key }: Listed, start: IsoDate): Pick<StudyEvent, "alma" | "almaStatus"> {
  if (entry.status === "other") return { almaStatus: { entry: key, on, text: entry.statusText } };
  return {
    alma: {
      entry: key,
      on,
      day: [...entry.dates].sort()[0] ?? start,
      ...(semester === null ? {} : { semester }),
      ...(entry.form === undefined ? {} : { form: entry.form }),
    },
  };
}

function datedExam(its: Listed, catalog: ProgrammeCatalog, periods: readonly ExamPeriod[]): StudyEvent | null {
  const { entry, on, semester, code } = its;
  const [day, second] = new Set(entry.dates);
  if (entry.status === "other" || day === undefined || second !== undefined || semester === null) return null;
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
    ...says(its, day),
    moduleCode: module.code,
    optional: false,
    estimated: false,
    resit: periodOf(day, periods)?.sitting === "resit",
    interimTest: false,
    cancelled: false,
    sourceUrl: ALMA_ORIGIN + ALMA_PATHS.enrollments,
    checkedOn: on,
  };
}

const daysApart = (one: IsoDate, other: IsoDate) => Math.abs(daysBetween(one, other));

const nearestDay = (entry: AlmaExamEntry, start: IsoDate): IsoDate | undefined =>
  [...entry.dates].sort((a, b) => daysApart(a, start) - daysApart(b, start))[0];

const periodOf = (day: IsoDate, periods: readonly ExamPeriod[]) =>
  periods.find((period) => period.start <= day && day <= period.end);

/** A single exam of another source; no interim test, which no registration in Alma covers. */
const isExam = (date: StudyEvent) =>
  date.category === "exam" && !date.interimTest && (date.end === undefined || date.end <= date.start);

/** In one exam period, or where none tells, a few weeks apart at most. */
function sameSitting(a: IsoDate, b: IsoDate, periods: readonly ExamPeriod[]): boolean {
  const [one, other] = [periodOf(a, periods), periodOf(b, periods)];
  return one && other ? one === other : daysApart(a, b) <= ONE_SITTING_DAYS;
}
