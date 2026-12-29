/** Termine's three zooms ("Woche | Monat | Semester") as pages: which page a day lies on, and which day a page opens. */
import {
  addDays,
  daysBetween,
  isoFromParts,
  mondayOf,
  nextSemester,
  parseIsoDate,
  semesterDates,
  semesterOfDate,
  semesterWeeks,
  weekPosition,
  weekday,
  type IsoDate,
  type SemesterCalendar,
} from "@studium-autopilot/core";
import type { DatesScale } from "../../state/settings";
import { count, dateRange, monthName, monthYear } from "../../ui/text";
import { breakName } from "../model/calendarNames";

/** How many semesters the calendar goes back and ahead of today's. */
const BACK = 2;
const AHEAD = 3;

/**
 * The days the calendar reaches, the same at every zoom, so a day chosen on one has its page on the others: with a reach of
 * its own per zoom, July 2028 stood in the month and in no week.
 */
export function calendarReach(today: IsoDate): { first: IsoDate; last: IsoDate } {
  const semester = semesterOfDate(today);
  const start = (steps: number) => semesterMonths(nextSemester(semester, steps))[0] ?? today;
  return { first: start(-BACK), last: addDays(start(AHEAD + 1), -1) };
}

/** `day`, or the nearest one the calendar reaches. */
export function withinReach(day: IsoDate, today: IsoDate): IsoDate {
  const { first, last } = calendarReach(today);
  return day < first ? first : day > last ? last : day;
}

export const pageCount = (scale: DatesScale, today: IsoDate) => pageOf(scale, calendarReach(today).last, today) + 1;

const monthIndex = (day: IsoDate) => {
  const { year, month } = parseIsoDate(day) ?? { year: 2026, month: 1 };
  return year * 12 + month - 1;
};

function semesterSteps(from: IsoDate, to: IsoDate): number {
  const target = semesterOfDate(to);
  const start = semesterOfDate(from);
  for (let steps = 0; steps <= 200; steps++) {
    if (nextSemester(start, steps) === target) return steps;
    if (nextSemester(start, -steps) === target) return -steps;
  }
  return 0;
}

/** The page `day` lies on; a day out of reach has the first or the last. */
export function pageOf(scale: DatesScale, day: IsoDate, today: IsoDate): number {
  const { first } = calendarReach(today);
  const at = withinReach(day, today);
  if (scale === "week") return Math.round(daysBetween(mondayOf(first), mondayOf(at)) / 7);
  return scale === "month" ? monthIndex(at) - monthIndex(first) : semesterSteps(first, at);
}

/** A page's first day: its Monday, its month's or semester's first. */
export function pageStart(scale: DatesScale, page: number, today: IsoDate): IsoDate {
  const { first } = calendarReach(today);
  if (scale === "week") return addDays(mondayOf(first), page * 7);
  if (scale === "month") {
    const index = monthIndex(first) + page;
    return isoFromParts(Math.floor(index / 12), (index % 12) + 1, 1);
  }
  return semesterMonths(nextSemester(semesterOfDate(first), page))[0] ?? today;
}

/**
 * The day chosen when the student turns to `page`: today where the page has it; a week keeps the weekday, a month opens on its
 * first, a semester on its first lecture day.
 */
export function dayOnPage(
  scale: DatesScale,
  page: number,
  { selected, today, calendar }: { selected: IsoDate; today: IsoDate; calendar: SemesterCalendar },
): IsoDate {
  if (page === pageOf(scale, today, today)) return today;
  const start = pageStart(scale, page, today);
  if (scale === "week") return addDays(start, weekday(selected) - 1);
  return scale === "month" ? start : semesterDates(calendar, semesterOfDate(start)).lectureStart;
}

/** The first days of a semester's six months. */
export function semesterMonths(semester: string): IsoDate[] {
  const winter = semester.startsWith("WS");
  const year = Number(/\d{4}/.exec(semester)?.[0] ?? 2026);
  const first = year * 12 + (winter ? 9 : 3);
  return [0, 1, 2, 3, 4, 5].map((i) => isoFromParts(Math.floor((first + i) / 12), ((first + i) % 12) + 1, 1));
}

/** The page's name: "November", another year's "November 2027", a semester's "WS 2026/27". */
export function scaleTitle(scale: DatesScale, day: IsoDate, today: IsoDate, full = false): string {
  if (scale === "semester") return semesterOfDate(day);
  const { year, month } = parseIsoDate(day) ?? { year: 2026, month: 1 };
  return !full && day.slice(0, 4) === today.slice(0, 4) ? monthName(month) : monthYear(year, month);
}

/** A semester's lecture period, under its name: "Vorlesungen 12.10. – 06.02.". */
export function lecturePeriod(calendar: SemesterCalendar, day: IsoDate, today: IsoDate): string {
  const { lectureStart, lectureEnd, estimated } = semesterDates(calendar, semesterOfDate(day));
  return `Vorlesungen ${dateRange(lectureStart, lectureEnd, today)}${estimated ? " (geschätzt)" : ""}`;
}

/** A week's number among the semester's lecture weeks, for the month: "6. Woche"; null outside them. */
export function lectureWeek(calendar: SemesterCalendar): (monday: IsoDate) => string | null {
  const known = new Map<string, ReadonlyMap<IsoDate, number>>();
  return (monday) => {
    const semester = semesterOfDate(addDays(monday, 4));
    const weeks =
      known.get(semester) ??
      new Map(
        semesterWeeks(calendar, semester).weeks.flatMap((w) => (w.lectureWeek ? [[w.monday, w.lectureWeek]] : [])),
      );
    known.set(semester, weeks);
    const week = weeks.get(monday);
    return week ? `${week}. Woche` : null;
  };
}

/** Where the day's week lies in the semester, in the student's own count: "Vorlesungswoche 6 von 16", "Weihnachtspause". */
export function semesterPlace(calendar: SemesterCalendar, day: IsoDate): string {
  const own = weekPosition(calendar, day);
  // Core counts a Sunday to the coming lecture week; the week in sight is the one it ends. A countdown and a phase go by the day.
  const place = own.kind === "lectures" && weekday(day) > 5 ? weekPosition(calendar, addDays(mondayOf(day), 4)) : own;
  if (place.kind === "lectures") return `Vorlesungswoche ${place.week} von ${place.total}`;
  if (place.kind === "break") return breakName(place.break) ?? "Vorlesungspause";
  if (place.kind === "examPeriod") return "Prüfungsphase";
  if (place.kind === "beforeLectures") return `${count(place.daysUntil, "Tag", "Tage")} bis Vorlesungsbeginn`;
  return "vorlesungsfrei";
}
