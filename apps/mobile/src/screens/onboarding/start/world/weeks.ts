import {
  addDays,
  nextSemester,
  planWeek,
  semesterOfDate,
  semesterWeeks,
  weekday,
  type IsoDate,
  type SemesterCalendar,
  type SemesterWeek,
} from "@studium-autopilot/core";
import type { Road, RoadKind } from "./roadModel";

/** A working day in the middle of its week. */
const MIDDLE = 2;

/** The first exams are written while the lectures still run: such a week is one of lectures. */
export function kindOf(week: SemesterWeek): RoadKind {
  if (week.kind === "lecture") return "lecture";
  if (week.examPeriod) return "exam";
  return week.kind === "break" ? "break" : "free";
}

/** The weeks of the semester the student is in, and of the next one. */
export function weeksOf(calendar: SemesterCalendar, today: IsoDate): { own: number; weeks: readonly SemesterWeek[] } {
  const name = semesterOfDate(addDays(planWeek(today).monday, 4));
  const own = semesterWeeks(calendar, name).weeks;
  const both = [...own, ...semesterWeeks(calendar, nextSemester(name, 1)).weeks];
  return { own: own.length, weeks: [...new Map(both.map((week) => [week.monday, week])).values()] };
}

/**
 * The Monday of the week at the student's feet: this one, or in a time without lectures the next that has some. Between two
 * semesters there would be nothing but bare ground for months, and the semester does lie ahead.
 */
export function roadBegins(calendar: SemesterCalendar, today: IsoDate): IsoDate {
  const now = planWeek(today).monday;
  return weeksOf(calendar, today).weeks.find((week) => week.monday >= now && week.kind === "lecture")?.monday ?? now;
}

/** The day one stands before: today, a Monday on a weekend, and the middle of a week that is still to come. */
export function standsBefore(calendar: SemesterCalendar, today: IsoDate): number {
  if (roadBegins(calendar, today) !== planWeek(today).monday) return MIDDLE;
  return weekday(today) > 5 ? 0 : weekday(today) - 1;
}

/** Whether the week at the student's feet is the one Heute shows. */
export const isThisWeek = (road: Pick<Road, "weeks">, today: IsoDate): boolean =>
  road.weeks.some((week) => week.index === 0 && week.monday === planWeek(today).monday);
