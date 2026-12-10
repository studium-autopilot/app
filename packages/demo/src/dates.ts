/**
 * The demo world is anchored to the injected clock: every date is "today ± n", so screenshots and App Review always see current
 * deadlines, this week's sessions and an exam a few weeks ahead. Berlin wall time via `core/time`, never the device's zone.
 */
import {
  addDays,
  formatClock,
  formatSemesterName,
  mondayOf,
  parseSemesterName,
  publishedCalendar,
  semesterDates,
  semesterOfDate,
  toBerlin,
  toDayNumber,
  weekday,
  type Clock,
  type IsoDate,
  type SemesterName,
} from "@studium-autopilot/core";

export interface DemoDay {
  today: IsoDate;
  /** Minutes after midnight, Berlin. */
  minute: number;
  /** Monday of the week the app shows: this week, from Saturday on the next one (as `planWeek` does). */
  week: IsoDate;
  semester: SemesterName;
  /** The winter semester the demo student's year hangs on: the current one, or in summer the one before. */
  winter: SemesterName;
}

export function demoDay(clock: Clock): DemoDay {
  const now = toBerlin(clock.now());
  const monday = mondayOf(now.date);
  const semester = semesterOfDate(now.date);
  const id = parseSemesterName(semester);
  const winter = id?.term === "winter" ? semester : formatSemesterName({ term: "winter", year: (id?.year ?? 2026) - 1 });
  return { today: now.date, minute: now.minute, week: weekday(now.date) >= 6 ? addDays(monday, 7) : monday, semester, winter };
}

/** A day and time relative to today: `{ days: -1, minute: 707 }` is yesterday 11:47. */
export interface Relative {
  days: number;
  minute: number;
}

export function at(day: DemoDay, relative: Relative): { date: IsoDate; minute: number } {
  return { date: addDays(day.today, relative.days), minute: relative.minute };
}

/** Lecture week of a date (1 = the week lectures start), or null outside the lecture period. */
export function lectureWeek(date: IsoDate): number | null {
  const dates = semesterDates(publishedCalendar(), semesterOfDate(date));
  if (date < dates.lectureStart || date > dates.lectureEnd) return null;
  return Math.floor((toDayNumber(date) - toDayNumber(mondayOf(dates.lectureStart))) / 7) + 1;
}

/** "WS 2026/27" → "WS26/27", "SS 2027" → "SS27", as Ovidius course titles carry the semester. */
export function shortSemester(name: SemesterName): string {
  return name.replace(/^(WS|SS) \d\d(\d\d)/, "$1$2");
}

const MONTHS = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];

/** A day as ILIAS shows it: "Heute", "Gestern", "Morgen", else "12. Nov 2026". */
export function iliasDay(date: IsoDate, today: IsoDate): string {
  if (date === today) return "Heute";
  if (date === addDays(today, -1)) return "Gestern";
  if (date === addDays(today, 1)) return "Morgen";
  return `${Number(date.slice(8, 10))}. ${MONTHS[Number(date.slice(5, 7)) - 1] ?? ""} ${date.slice(0, 4)}`;
}

/** "Gestern, 11:47" */
export function iliasDateTime(date: IsoDate, minute: number, today: IsoDate): string {
  return `${iliasDay(date, today)}, ${formatClock(minute)}`;
}

/** "20261109T101500", Berlin wall time for `DTSTART;TZID=Europe/Berlin:`. */
export function icsLocal(date: IsoDate, minute: number): string {
  return `${date.replace(/-/g, "")}T${formatClock(minute).replace(":", "")}00`;
}
