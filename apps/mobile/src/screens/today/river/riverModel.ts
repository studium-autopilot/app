/** Heute's semester as a river: its weeks, the dates that stand in it, and where the exam periods cross it. */
import {
  addDays,
  daysBetween,
  deadlines,
  examsInChosenSitting,
  isMandatory,
  notStudentsExam,
  type Deadline,
  type Exam,
  type IsoDate,
  type SemesterWeeks,
  type StudyData,
} from "@studium-autopilot/core";

export interface RiverWeek {
  monday: IsoDate;
  kind: "lecture" | "break" | "free";
  /** 1–12: the month most of the week lies in, never one after the semester. */
  month: number;
}

export type RiverDate =
  | { kind: "deadline"; id: string; date: IsoDate; deadline: Deadline }
  | { kind: "exam"; id: string; date: IsoDate; exam: Exam };

export interface River {
  /** The Monday the river begins with, and how many days it is long (whole weeks). */
  start: IsoDate;
  days: number;
  weeks: readonly RiverWeek[];
  /** The deadlines that matter and the exams still to write, today's included, in their order; also those after the semester. */
  ahead: readonly RiverDate[];
  /** The days of the exams the student wrote in this semester. */
  written: readonly IsoDate[];
  bridges: readonly { start: IsoDate; end: IsoDate }[];
}

const monthOf = (date: IsoDate) => Number(date.slice(5, 7));

export function riverOf(study: StudyData, semester: SemesterWeeks, today: IsoDate): River {
  const { weeks } = semester;
  const last = semester.semester.end;
  const start = weeks[0]?.monday ?? semester.semester.start;
  const end = addDays(start, weeks.length * 7 - 1);
  const exams = examsInChosenSitting(study, today).filter(
    (exam) => !exam.interimTest && !notStudentsExam(exam, study, today),
  );
  const ahead: RiverDate[] = [
    ...deadlines(study, today)
      .filter((deadline) => isMandatory(deadline.event))
      .map((deadline) => ({ kind: "deadline" as const, id: deadline.event.id, date: deadline.keyDate, deadline })),
    ...exams
      .filter((exam) => exam.open)
      .map((exam) => ({ kind: "exam" as const, id: exam.event.id, date: exam.date, exam })),
  ].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  // Two departments' exam periods may overlap: one bridge, not two drawn over each other.
  const bridges: { start: IsoDate; end: IsoDate }[] = [];
  for (const period of [...study.calendar.examPeriods].sort((a, b) => (a.start < b.start ? -1 : 1))) {
    if (period.end < start || period.start > end) continue;
    const from = period.start < start ? start : period.start;
    const to = period.end > end ? end : period.end;
    const before = bridges[bridges.length - 1];
    if (before && from <= addDays(before.end, 1)) before.end = to > before.end ? to : before.end;
    else bridges.push({ start: from, end: to });
  }
  return {
    start,
    days: weeks.length * 7,
    weeks: weeks.map((week) => {
      const middle = addDays(week.monday, 3);
      return {
        monday: week.monday,
        kind: week.kind === "lectureFree" ? "free" : week.kind,
        month: monthOf(middle > last ? last : middle),
      };
    }),
    ahead,
    written: exams.filter((exam) => exam.date < today && exam.date >= start).map((exam) => exam.date),
    bridges,
  };
}

/** Where a day lies on the river, 0 to 1. */
export function shareOf(river: River, date: IsoDate): number {
  const day = daysBetween(river.start, date) + 0.5;
  return Math.min(1, Math.max(0, day / Math.max(1, river.days)));
}

/** The dates of the week from `monday`. */
export function datesOfWeek(river: River, monday: IsoDate): readonly RiverDate[] {
  const sunday = addDays(monday, 6);
  return river.ahead.filter((entry) => entry.date >= monday && entry.date <= sunday);
}

/** What the card names under the river: the next deadline and the next exam, in their order. Fristen lists the rest. */
export function nextDates(river: River): readonly RiverDate[] {
  return river.ahead.filter((entry, i) => river.ahead.findIndex((other) => other.kind === entry.kind) === i);
}
