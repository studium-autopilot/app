/** What Heute's river says: the head on the sky, for today and for a week the student looks at, and the dates under the water. */
import {
  daysBetween,
  nextSemester,
  semesterDates,
  type IsoDate,
  type SemesterCalendar,
  type SemesterWeek,
  type SemesterWeeks,
  type WeekPosition,
} from "@studium-autopilot/core";
import { count, dateRange, distance, guessWord, joinParts, shortDate, time } from "../../../ui/text";
import { breakName } from "../../model/calendarNames";
import { eventTitle } from "../../model/events";
import type { NoExamReason } from "../../dates/datesModel";
import { noDeadline, noExam } from "../emptyTiles";
import type { MissingData } from "../dataState";
import { nextDates, type River, type RiverDate } from "./riverModel";

export interface Head {
  title: string;
  sub: string;
}

/** Every exam of the semester is written and none is ahead, after the lectures. */
export function allWritten(river: River, position: WeekPosition): boolean {
  return (
    river.written.length > 0 &&
    (position.kind === "examPeriod" || position.kind === "lectureFree") &&
    !river.ahead.some((entry) => entry.kind === "exam")
  );
}

export function headToday(river: River, position: WeekPosition, today: IsoDate): Head {
  if (allWritten(river, position))
    return {
      title: "Alles geschrieben",
      sub: `${count(river.written.length, "Prüfung liegt", "Prüfungen liegen")} hinter dir`,
    };
  switch (position.kind) {
    case "lectures":
      return {
        title: `Woche ${position.week} von ${position.total}`,
        sub: `noch ${count(Math.max(0, daysBetween(today, position.semester.lectureEnd)), "Tag", "Tage")} Vorlesungen`,
      };
    case "break":
      return {
        title: breakName(position.break) ?? "vorlesungsfrei",
        sub: `bis ${shortDate(position.break.end, today)}`,
      };
    case "examPeriod": {
      const { start, end } = position.period;
      const open = river.ahead.filter((entry) => entry.kind === "exam" && entry.date <= end).length;
      return {
        title: "Prüfungsphase",
        sub: open ? `noch ${count(open, "Prüfung", "Prüfungen")}` : dateRange(start, end, today),
      };
    }
    case "beforeLectures": {
      const { lectureStart } = position.semester;
      return {
        title: `Noch ${count(daysBetween(today, lectureStart), "Tag", "Tage")}`,
        sub: `Vorlesungen ab ${shortDate(lectureStart, today)}`,
      };
    }
    case "lectureFree":
      return { title: "vorlesungsfrei", sub: `bis ${shortDate(position.semester.end, today)}` };
  }
}

/** The head for a week the student moved the boat to. */
export function headOfWeek(week: SemesterWeek, today: IsoDate): Head {
  const title =
    week.lectureWeek !== null
      ? `Woche ${week.lectureWeek}`
      : week.break
        ? (breakName(week.break) ?? "vorlesungsfrei")
        : week.examPeriod
          ? "Prüfungsphase"
          : "vorlesungsfrei";
  const estimated = week.lectureWeek === null && !week.break && week.examPeriod?.estimated;
  return { title, sub: joinParts(dateRange(week.monday, week.sunday, today), estimated ? "geschätzt" : null) };
}

export interface Port {
  key: string;
  /** The date it leads to; none where there is nothing to open. */
  entry: RiverDate | null;
  /** The flag beside it. */
  kind: RiverDate["kind"] | null;
  when: string;
  what?: string;
  date?: string;
  /** Due today or tomorrow. */
  near: boolean;
}

function portDate(entry: RiverDate, today: IsoDate): string {
  if (entry.kind === "exam") {
    const { exam } = entry;
    return joinParts(
      shortDate(exam.date, today),
      exam.startMinute !== undefined ? time(exam.startMinute) : null,
      guessWord(exam),
    );
  }
  const { deadline } = entry;
  const clock = deadline.keyMinute !== undefined ? time(deadline.keyMinute) : null;
  const day = shortDate(deadline.keyDate, today);
  // A window still to open can't be settled yet: it says from when.
  const opens =
    deadline.start > today && deadline.end > deadline.start ? `ab ${shortDate(deadline.start, today)}` : null;
  return joinParts(opens, deadline.end > deadline.start ? `bis ${day}` : day, clock, guessWord(deadline));
}

/** Under its day: how far off it is, and when. */
function portDistance(entry: RiverDate, today: IsoDate): string {
  const [minute, guess] =
    entry.kind === "exam"
      ? [entry.exam.startMinute, guessWord(entry.exam)]
      : [entry.deadline.keyMinute, guessWord(entry.deadline)];
  return joinParts(distance(entry.date, today), minute !== undefined ? time(minute) : null, guess);
}

function portOf(entry: RiverDate, today: IsoDate, dated: boolean): Port {
  const title = entry.kind === "exam" ? eventTitle(entry.exam.event) : eventTitle(entry.deadline.event);
  return {
    key: entry.id,
    entry,
    kind: entry.kind,
    when: dated ? shortDate(entry.date, today) : distance(entry.date, today),
    what: title,
    date: dated ? portDistance(entry, today) : portDate(entry, today),
    near: !dated && entry.kind === "deadline" && daysBetween(today, entry.date) <= 1,
  };
}

/** What a week the student looks at holds; at most `room`, the last place counting what didn't fit. */
export function portsOfWeek(entries: readonly RiverDate[], today: IsoDate, room: number): readonly Port[] {
  if (!entries.length)
    return [{ key: "none", entry: null, kind: null, when: "Nichts fällig", date: "in dieser Woche", near: false }];
  const shown = entries.length > room ? entries.slice(0, room - 1) : entries;
  const rest = entries.length - shown.length;
  return [
    ...shown.map((entry) => portOf(entry, today, true)),
    ...(rest
      ? [{ key: "rest", entry: null, kind: null, when: `+ ${rest}`, date: "in dieser Woche", near: false }]
      : []),
  ];
}

export interface PortFacts {
  river: River;
  semester: SemesterWeeks;
  position: WeekPosition;
  calendar: SemesterCalendar;
  today: IsoDate;
  missing: MissingData & { login: boolean };
  /** A programme whose exams the app doesn't have yet: no word about them. */
  noExams: boolean;
  /** Why no exam has a date, as Prüfungen says it. */
  noExamReason: NoExamReason;
}

/** The next deadline and the next exam in their order. A kind without one says so, or that it isn't loaded; after the last exam, the next semester. */
export function portsAhead({
  river,
  semester,
  position,
  calendar,
  today,
  missing,
  noExams,
  noExamReason,
}: PortFacts): readonly Port[] {
  const next = nextDates(river);
  const ports = next.map((entry) => portOf(entry, today, false));
  const empty = (key: string, when: string, what: string, date?: string): Port => ({
    key,
    entry: null,
    kind: null,
    when,
    what,
    ...(date ? { date } : {}),
    near: false,
  });
  if (!next.some((entry) => entry.kind === "deadline")) {
    const { value, sub } = noDeadline(missing);
    ports.push(empty("deadline", value, "Nächste Frist", sub));
  }
  if (allWritten(river, position)) {
    const { lectureStart } = semesterDates(calendar, nextSemester(semester.semester.name));
    ports.push(
      empty("semester", distance(lectureStart, today), "Neues Semester", `ab ${shortDate(lectureStart, today)}`),
    );
  } else if (!noExams && !next.some((entry) => entry.kind === "exam")) {
    const { value, sub } = noExam(missing, noExamReason);
    ports.push(empty("exam", value, "Nächste Prüfung", sub));
  }
  return ports;
}
