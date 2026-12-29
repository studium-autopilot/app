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

/** How far back and ahead of today the pages go. */
const REACH: Readonly<Record<DatesScale, { back: number; ahead: number }>> = {
  week: { back: 60, ahead: 80 },
  month: { back: 14, ahead: 20 },
  semester: { back: 2, ahead: 3 },
};

export const pageCount = (scale: DatesScale) => REACH[scale].back + REACH[scale].ahead + 1;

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

/** The page `day` lies on, clamped to the pages there are. */
export function pageOf(scale: DatesScale, day: IsoDate, today: IsoDate): number {
  const steps =
    scale === "week"
      ? Math.round(daysBetween(mondayOf(today), mondayOf(day)) / 7)
      : scale === "month"
        ? monthIndex(day) - monthIndex(today)
        : semesterSteps(today, day);
  return Math.min(pageCount(scale) - 1, Math.max(0, steps + REACH[scale].back));
}

/** A page's first day: its Monday, its month's or semester's first. */
export function pageStart(scale: DatesScale, page: number, today: IsoDate): IsoDate {
  const steps = page - REACH[scale].back;
  if (scale === "week") return addDays(mondayOf(today), steps * 7);
  if (scale === "month") {
    const index = monthIndex(today) + steps;
    return isoFromParts(Math.floor(index / 12), (index % 12) + 1, 1);
  }
  return semesterMonths(nextSemester(semesterOfDate(today), steps))[0] ?? today;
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
  // Core counts a weekend to the coming week; the week in sight is the one the weekend ends.
  const at = weekday(day) > 5 ? addDays(mondayOf(day), 4) : day;
  const place = weekPosition(calendar, at);
  if (place.kind === "lectures") return `Vorlesungswoche ${place.week} von ${place.total}`;
  if (place.kind === "break") return breakName(place.break) ?? "Vorlesungspause";
  if (place.kind === "examPeriod") return "Prüfungsphase";
  if (place.kind === "beforeLectures") return `${count(place.daysUntil, "Tag", "Tage")} bis Vorlesungsbeginn`;
  return "vorlesungsfrei";
}
