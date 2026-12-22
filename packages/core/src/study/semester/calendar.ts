/**
 * The university's semester calendar: lecture periods, lecture-free breaks and single days off, plus the exam periods of the
 * department. Published semesters come from `data/semesters.json` (the university's table, 2016–2029); any other semester is
 * estimated by rule (`estimateSemester`) and flagged, never presented as published.
 */
import * as v from "valibot";
import published from "../../../data/semesters.json";
import { isIsoDate, type IsoDate } from "../../time/isoDate";
import { CENTRAL_DEPARTMENT } from "../catalog/department";
import { estimateSemester } from "./estimate";
import { isSemesterName, type SemesterName } from "./semesterName";

export type BreakKind = "christmas" | "whitsun" | "other";
export type DayOffKind =
  | "allSaints"
  | "reformationDay"
  | "goodFriday"
  | "easterMonday"
  | "labourDay"
  | "ascension"
  | "corpusChristi"
  | "other";

export interface LectureBreak {
  kind: BreakKind;
  /** As the university publishes it; absent for estimates (the app names them by kind). */
  name?: string;
  start: IsoDate;
  /** Inclusive. */
  end: IsoDate;
  estimated: boolean;
}

export interface DayOff {
  kind: DayOffKind;
  name?: string;
  date: IsoDate;
  estimated: boolean;
}

export interface SemesterDates {
  name: SemesterName;
  start: IsoDate;
  end: IsoDate;
  lectureStart: IsoDate;
  lectureEnd: IsoDate;
  breaks: readonly LectureBreak[];
  daysOff: readonly DayOff[];
  /** The lecture period is not published yet; computed by rule. */
  estimated: boolean;
}

export type ExamSitting = "main" | "resit";

/** Haupttermin or Nachholtermin of a semester, from the central data. */
export interface ExamPeriod {
  semester: SemesterName;
  sitting: ExamSitting;
  start: IsoDate;
  end: IsoDate;
  estimated: boolean;
  /** The department the period belongs to (`fachbereich` in `semester.json`); absent in legacy v1 JSON means `CENTRAL_DEPARTMENT`. */
  department?: string;
}

/**
 * Exam periods belonging to one of `departments`; periods without `department` (legacy v1 JSON) count as `CENTRAL_DEPARTMENT`.
 * When a composed degree spans several departments that each publish a period for the same `(semester, sitting)`, those periods
 * are merged into one union range so callers keep the single-period-per-`(semester, sitting)` invariant.
 */
export function examPeriodsFor(
  periods: readonly ExamPeriod[],
  departments: ReadonlySet<string>,
): readonly ExamPeriod[] {
  if (!departments.size) return [];
  const merged = new Map<string, { period: ExamPeriod; depts: Set<string> }>();
  for (const period of periods) {
    const dept = period.department ?? CENTRAL_DEPARTMENT;
    if (!departments.has(dept)) continue;
    const key = `${period.semester}\0${period.sitting}`;
    const entry = merged.get(key);
    if (!entry) {
      merged.set(key, { period, depts: new Set([dept]) });
      continue;
    }
    entry.depts.add(dept);
    const singleDept = entry.depts.size === 1 ? (entry.period.department ?? period.department) : undefined;
    entry.period = {
      semester: entry.period.semester,
      sitting: entry.period.sitting,
      start: period.start < entry.period.start ? period.start : entry.period.start,
      end: period.end > entry.period.end ? period.end : entry.period.end,
      estimated: entry.period.estimated || period.estimated,
      ...(singleDept !== undefined ? { department: singleDept } : {}),
    };
  }
  return [...merged.values()].map((entry) => entry.period);
}

export interface SemesterCalendar {
  semesters: readonly SemesterDates[];
  examPeriods: readonly ExamPeriod[];
}

const date = v.pipe(
  v.string(),
  v.check((value: string) => isIsoDate(value), "not an ISO date"),
);
const estimated = v.optional(v.boolean(), false);
const SemesterSchema = v.object({
  name: v.pipe(
    v.string(),
    v.check((value: string) => isSemesterName(value), "not a semester name"),
  ),
  start: date,
  end: date,
  lectureStart: date,
  lectureEnd: date,
  breaks: v.array(
    v.object({
      kind: v.picklist(["christmas", "whitsun", "other"]),
      name: v.exactOptional(v.string()),
      start: date,
      end: date,
      estimated,
    }),
  ),
  daysOff: v.array(
    v.object({
      kind: v.picklist([
        "allSaints",
        "reformationDay",
        "goodFriday",
        "easterMonday",
        "labourDay",
        "ascension",
        "corpusChristi",
        "other",
      ]),
      name: v.exactOptional(v.string()),
      date,
      estimated,
    }),
  ),
  estimated,
});
const FileSchema = v.object({ source: v.string(), checkedOn: date, semesters: v.array(SemesterSchema) });

export type CalendarResult =
  | { kind: "ok"; calendar: SemesterCalendar }
  | { kind: "invalid"; issues: readonly string[] };

/** Semester list in the shape of `data/semesters.json`; exam periods are added by the caller from the central data. */
export function parseSemesterCalendar(raw: unknown): CalendarResult {
  const result = v.safeParse(FileSchema, raw);
  if (!result.success) {
    return {
      kind: "invalid",
      issues: result.issues.map((issue) => `${v.getDotPath(issue) ?? "calendar"}: ${issue.message}`),
    };
  }
  const issues: string[] = [];
  for (const s of result.output.semesters) {
    if (!(s.start <= s.lectureStart && s.lectureStart <= s.lectureEnd && s.lectureEnd <= s.end))
      issues.push(`${s.name}: dates out of order`);
    for (const b of s.breaks) if (b.end < b.start) issues.push(`${s.name}: break ends before it starts`);
  }
  if (issues.length) return { kind: "invalid", issues };
  return { kind: "ok", calendar: { semesters: result.output.semesters, examPeriods: [] } };
}

let publishedCalendarCache: SemesterCalendar | undefined;

/**
 * The bundled published calendar, without exam periods. Invalid bundled data is a programming error and throws. Parsed once per
 * process: the file can't change while the app runs, and validating it costs real time on Hermes.
 */
export function publishedCalendar(): SemesterCalendar {
  if (publishedCalendarCache) return publishedCalendarCache;
  const result = parseSemesterCalendar(published);
  if (result.kind === "invalid") throw new Error(`Bundled semester calendar is invalid: ${result.issues.join("; ")}`);
  publishedCalendarCache = result.calendar;
  return publishedCalendarCache;
}

/** Published dates of a semester, else the labelled estimate. */
export function semesterDates(calendar: SemesterCalendar, name: SemesterName): SemesterDates {
  return calendar.semesters.find((s) => s.name === name) ?? estimateSemester(name);
}
