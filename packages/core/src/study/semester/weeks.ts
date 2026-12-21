/**
 * Weeks of a semester and where a day lies in it. `semesterWeeks` is the single source for lecture-week numbers: the dashboard
 * strip, "Vorlesungswoche n von m" and the progress view all read it, so they can't disagree about a week that is partly a
 * break (the week of 21.12.2026 has two teaching days and counts; 28.12.–03.01. has none and doesn't).
 */
import { addDays, daysBetween, mondayOf, weekday, type IsoDate } from "../../time/isoDate";
import {
  semesterDates,
  type ExamPeriod,
  type LectureBreak,
  type SemesterCalendar,
  type SemesterDates,
} from "./calendar";
import { semesterOfDate, type SemesterName } from "./semesterName";
import { isTeachingDayIn } from "./teachingDays";

/** The week "this week" means: Monday to Friday the running one, on Saturday and Sunday already the coming one. */
export interface PlanWeek {
  monday: IsoDate;
  friday: IsoDate;
  sunday: IsoDate;
  /** True on Saturday and Sunday, when the plan week is the next calendar week. */
  shifted: boolean;
}

export function planWeek(date: IsoDate): PlanWeek {
  const shifted = weekday(date) >= 6;
  const monday = shifted ? addDays(mondayOf(date), 7) : mondayOf(date);
  return { monday, friday: addDays(monday, 4), sunday: addDays(monday, 6), shifted };
}

export interface SemesterWeek {
  monday: IsoDate;
  sunday: IsoDate;
  /** `lecture`: at least one teaching day Monday to Friday; `break`: inside the lecture period without one. */
  kind: "lecture" | "break" | "lectureFree";
  /** 1-based number among lecture weeks, null otherwise. */
  lectureWeek: number | null;
  /** The break that empties a break week. */
  break: LectureBreak | null;
  /** An exam period overlapping the week (also during the last lecture weeks). */
  examPeriod: ExamPeriod | null;
}

export interface SemesterWeeks {
  semester: SemesterDates;
  weeks: readonly SemesterWeek[];
  /** Number of lecture weeks. */
  total: number;
}

/** Calendar weeks from the Monday of the semester start to the semester end. */
export function semesterWeeks(calendar: SemesterCalendar, name: SemesterName): SemesterWeeks {
  const semester = semesterDates(calendar, name);
  const weeks: SemesterWeek[] = [];
  let count = 0;
  for (let monday = mondayOf(semester.start); monday <= semester.end; monday = addDays(monday, 7)) {
    const sunday = addDays(monday, 6);
    const workdays = [0, 1, 2, 3, 4].map((i) => addDays(monday, i));
    const teaching = workdays.some((day) => isTeachingDayIn(semester, day));
    const inLectures = workdays.some((day) => semester.lectureStart <= day && day <= semester.lectureEnd);
    const kind = teaching ? "lecture" : inLectures ? "break" : "lectureFree";
    if (teaching) count++;
    weeks.push({
      monday,
      sunday,
      kind,
      lectureWeek: teaching ? count : null,
      break:
        kind === "break"
          ? (semester.breaks.find((b) => b.start <= addDays(monday, 4) && b.end >= monday) ?? null)
          : null,
      examPeriod: calendar.examPeriods.find((p) => p.start <= sunday && p.end >= monday) ?? null,
    });
  }
  return { semester, weeks, total: count };
}

export type WeekPosition =
  | { kind: "break"; semester: SemesterDates; break: LectureBreak }
  | { kind: "examPeriod"; semester: SemesterDates; period: ExamPeriod }
  | { kind: "beforeLectures"; semester: SemesterDates; daysUntil: number }
  | { kind: "lectures"; semester: SemesterDates; week: number; total: number; examPeriod: ExamPeriod | null }
  | { kind: "lectureFree"; semester: SemesterDates };

/**
 * Where a day lies in a semester (by default the one containing it; the study-progress view passes the first study semester for
 * days before the study start). A break wins over everything, an exam period wins outside the lectures. The lecture-week number
 * follows the plan week, so on a Sunday it is already the coming week's number.
 */
export function weekPosition(
  calendar: SemesterCalendar,
  date: IsoDate,
  semester: SemesterName = semesterOfDate(date),
): WeekPosition {
  const { semester: dates, weeks, total } = semesterWeeks(calendar, semester);
  const inBreak = dates.breaks.find((b) => b.start <= date && date <= b.end);
  if (inBreak) return { kind: "break", semester: dates, break: inBreak };
  const inLectures = dates.lectureStart <= date && date <= dates.lectureEnd;
  const period = calendar.examPeriods.find((p) => p.start <= date && date <= p.end) ?? null;
  if (period && !inLectures) return { kind: "examPeriod", semester: dates, period };
  if (date < dates.lectureStart)
    return { kind: "beforeLectures", semester: dates, daysUntil: daysBetween(date, dates.lectureStart) };
  if (!inLectures) return { kind: "lectureFree", semester: dates };
  const target = planWeek(date).monday;
  let week = 1;
  for (const w of weeks) if (w.monday <= target && w.lectureWeek !== null) week = w.lectureWeek;
  return { kind: "lectures", semester: dates, week, total, examPeriod: period };
}
