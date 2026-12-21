/**
 * What the calendar says about a week without sessions (`WeekGrid.empty`), so the week card can tell the student more than
 * "vorlesungsfrei": the exam period it lies in, when lectures begin next, and the next week of the timetable with sessions.
 */
import type { BerlinTime } from "../../time/berlin";
import { addDays, type IsoDate } from "../../time/isoDate";
import { semesterDates, type ExamPeriod, type SemesterCalendar } from "../semester/calendar";
import { nextSemester, semesterOfDate } from "../semester/semesterName";
import type { Timetable } from "./sessions";
import { weekGrid } from "./weekGrid";

/** How far a quiet week looks ahead for one with sessions: from February's last lectures to the next semester's first. */
const LOOK_AHEAD_WEEKS = 30;

export interface QuietWeek {
  /** An exam period overlapping the week (Haupttermin or Nachholtermin, published or estimated). */
  examPeriod: ExamPeriod | null;
  /** The first lecture day after the week's Friday: this semester's start, else the next semester's (estimated if unpublished). */
  lecturesFrom: { date: IsoDate; estimated: boolean };
  /** Monday of the first later week the timetable has sessions in, within `LOOK_AHEAD_WEEKS`; null when it has none. */
  nextTeachingWeek: IsoDate | null;
}

export function quietWeek(
  timetable: Timetable,
  calendar: SemesterCalendar,
  monday: IsoDate,
  now: BerlinTime,
): QuietWeek {
  const friday = addDays(monday, 4);
  const sunday = addDays(monday, 6);
  const examPeriod = calendar.examPeriods.find((p) => p.start <= sunday && p.end >= monday) ?? null;
  const own = semesterDates(calendar, semesterOfDate(friday));
  const next = own.lectureStart > friday ? own : semesterDates(calendar, nextSemester(own.name));
  let nextTeachingWeek: IsoDate | null = null;
  for (let week = 1; week <= LOOK_AHEAD_WEEKS && nextTeachingWeek === null; week++) {
    const later = addDays(monday, 7 * week);
    if (!weekGrid(timetable, calendar, later, now).empty) nextTeachingWeek = later;
  }
  return { examPeriod, lecturesFrom: { date: next.lectureStart, estimated: next.estimated }, nextTeachingWeek };
}
