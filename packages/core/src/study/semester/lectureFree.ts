/**
 * Days without lectures, by the semester calendar: a break (Weihnachtspause), a day off (Christi Himmelfahrt) and the time
 * between two lecture periods, which no entry of the central data covers (the 07.02. – 11.04.2027 between WS and SS). The
 * calendar's teaching days are the one source (`isTeachingDayIn`), so a day is lecture-free here exactly when no weekly course
 * meets on it.
 */
import type { IsoDate } from "../../time/isoDate";
import type { DayOff, LectureBreak, SemesterCalendar } from "./calendar";
import { isTeachingDayIn, semesterDatesOn } from "./teachingDays";

export interface LectureFreeDay {
  /** The semester's dates, its break or its day off are estimated by rule, not published. */
  estimated: boolean;
  /** The break the day lies in, with its published name or, estimated, only its kind (the app names it). */
  break?: LectureBreak;
  /** The day off the day is ("Allerheiligen"); none between two lecture periods. */
  dayOff?: DayOff;
}

/** Over all dates: null on a teaching day, else whether the calendar dates that free the day are estimated, and which they are. */
export function lectureFreeDays(calendar: SemesterCalendar): (date: IsoDate) => LectureFreeDay | null {
  const semesterOn = semesterDatesOn(calendar);
  return (date) => {
    const semester = semesterOn(date);
    if (isTeachingDayIn(semester, date)) return null;
    const pause = semester.breaks.find((b) => b.start <= date && date <= b.end);
    const off = semester.daysOff.find((d) => d.date === date);
    return {
      estimated: semester.estimated || Boolean(pause?.estimated) || Boolean(off?.estimated),
      ...(pause ? { break: pause } : {}),
      ...(off ? { dayOff: off } : {}),
    };
  };
}
