import {
  addDays,
  daysBetween,
  deadlines,
  entriesBetween,
  isMandatory,
  lectureFreeDays,
  mondayOf,
  upcomingExams,
  weekday,
  type IsoDate,
  type StudyData,
  type Timetable,
} from "@studium-autopilot/core";
import { dayOffName } from "../../model/calendarNames";
import { weekModuleName } from "../../model/moduleNames";
import type { HorizonDay, HorizonWeek } from "./dayTypes";

/** More than anyone writes in two semesters. */
const EXAMS = 40;
/** Up to five weeks are drawn by the day; the weeks between two semesters by the week. */
export const HORIZON_DAYS = 35;

export interface HorizonInput {
  study: StudyData;
  timetable: Timetable;
  today: IsoDate;
  /** The day of the next class or exam. */
  date: IsoDate;
  /** The day of the next deadline. */
  deadline: IsoDate | null;
  /** The series whose group isn't the student's for sure: their colour would promise a class. */
  unsure: ReadonlyMap<string, string>;
  moduleColour: (code: string | undefined) => string;
}

/** What each day to come holds, for the weeks a student looks ahead over. */
export function horizonOf(input: HorizonInput) {
  const { study, timetable, today, date, deadline, unsure } = input;
  const free = lectureFreeDays(study.calendar);
  const away = Math.max(0, daysBetween(today, date));
  const exams = new Set(upcomingExams(study, today, EXAMS).map((exam) => exam.date));
  // As the tile "Nächste Frist" does, without the optional offers: a mark that costs nothing to miss would frighten.
  const dues = new Map<IsoDate, string | null>();
  for (const { event, keyDate } of deadlines(study, today).filter((row) => isMandatory(row.event)))
    if (!dues.has(keyDate))
      dues.set(keyDate, event.moduleCode ? weekModuleName(study.catalog, event.moduleCode, false) : null);
  const dayOf = (day: IsoDate): HorizonDay => {
    const off = free(day);
    return {
      date: day,
      weekend: weekday(day) > 5,
      free: off !== null,
      holiday: off?.dayOff ? dayOffName(off.dayOff) : null,
      deadline: day === deadline,
      exam: exams.has(day),
      due: day !== deadline && dues.has(day),
      dueFor: day === deadline ? null : (dues.get(day) ?? null),
      classes: entriesBetween(timetable, day, day)
        .filter((entry) => entry.session.status !== "cancelled" && !unsure.has(entry.series.id))
        .map((entry) => input.moduleColour(entry.series.moduleCode)),
      back: day === date && away > 0,
    };
  };
  const days = (from: IsoDate, count: number) => Array.from({ length: count }, (_, i) => dayOf(addDays(from, i)));
  const weekOf = (monday: IsoDate): HorizonWeek => {
    const all = days(monday, 7);
    const work = all.slice(0, 5);
    return {
      monday,
      free: work.every((day) => day.free),
      deadline: all.some((day) => day.deadline),
      exam: all.some((day) => day.exam),
      due: all.some((day) => day.due),
      classes: [...new Set(all.flatMap((day) => day.classes))],
      back: all.some((day) => day.back),
    };
  };
  const first = mondayOf(today);
  return {
    dayOf,
    horizon: away > 0 && away < HORIZON_DAYS ? days(today, away + 1) : [],
    weeks:
      away >= HORIZON_DAYS
        ? Array.from({ length: Math.floor(daysBetween(first, date) / 7) + 1 }, (_, i) => weekOf(addDays(first, i * 7)))
        : [],
  };
}
