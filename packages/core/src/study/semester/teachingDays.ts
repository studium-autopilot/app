/**
 * Teaching days: inside a lecture period, outside its breaks and days off. The one predicate behind lecture weeks and the
 * expansion of weekly course series into concrete sessions.
 */
import { addDays, compareIsoDate, daysBetween, weekday, type IsoDate } from "../../time/isoDate";
import { semesterDates, type SemesterCalendar, type SemesterDates } from "./calendar";
import { semesterOfDate } from "./semesterName";

export function isTeachingDayIn(semester: SemesterDates, date: IsoDate): boolean {
  if (date < semester.lectureStart || date > semester.lectureEnd) return false;
  if (semester.breaks.some((b) => b.start <= date && date <= b.end)) return false;
  return !semester.daysOff.some((day) => day.date === date);
}

/** The dates of the semester a date lies in, each semester looked up once; unpublished semesters by their (flagged) estimate. */
export function semesterDatesOn(calendar: SemesterCalendar): (date: IsoDate) => SemesterDates {
  const bySemester = new Map<string, SemesterDates>();
  return (date) => {
    const name = semesterOfDate(date);
    let semester = bySemester.get(name);
    if (!semester) {
      semester = semesterDates(calendar, name);
      bySemester.set(name, semester);
    }
    return semester;
  };
}

/** Predicate over all dates; unpublished semesters use their (flagged) estimate. Weekdays are not filtered: block courses exist. */
export function teachingDays(calendar: SemesterCalendar): (date: IsoDate) => boolean {
  const semesterOn = semesterDatesOn(calendar);
  return (date) => isTeachingDayIn(semesterOn(date), date);
}

export interface WeeklyRule {
  /** First day the series may run (the Alma "von"), not necessarily on its weekday. */
  from: IsoDate;
  /** Last day (inclusive). */
  until: IsoDate;
  /** ISO weekday, 1 = Monday. */
  weekday: number;
  /** 1 = weekly, 2 = every other week. */
  everyWeeks: number;
}

/**
 * Dates of a weekly or fortnightly series that fall on teaching days. The rhythm counts from the series' first occurrence on its
 * weekday, not from `from`: counting from `from` put fortnightly series into the wrong weeks when `from` lay four or more days
 * before the weekday.
 */
export function seriesDates(rule: WeeklyRule, isTeachingDay: (date: IsoDate) => boolean): IsoDate[] {
  const first = addDays(rule.from, (rule.weekday - weekday(rule.from) + 7) % 7);
  const step = 7 * Math.max(1, Math.floor(rule.everyWeeks));
  const dates: IsoDate[] = [];
  for (let date = first; compareIsoDate(date, rule.until) <= 0; date = addDays(date, step)) {
    if (isTeachingDay(date)) dates.push(date);
  }
  return dates;
}

/** Whole weeks between two Mondays (or any two days of the same weekday). */
export function weeksBetween(from: IsoDate, to: IsoDate): number {
  return Math.round(daysBetween(from, to) / 7);
}
