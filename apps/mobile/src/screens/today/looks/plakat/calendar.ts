/** The break as a calendar: which days or weeks it draws, and the word that says what a marked one is. */
import { addDays, daysBetween, mondayOf, type IsoDate } from "@studium-autopilot/core";
import { monthShort, shortDate } from "../../../../ui/text";
import type { Day, HorizonDay } from "../dayTypes";

export type Mark = "exam" | "deadline" | "back" | "due" | "today" | "holiday" | null;

export interface DayCell extends HorizonDay {
  mark: Mark;
  /** What the mark is called, longest first; the cell takes the first that fits. */
  words: readonly string[];
}

export interface WeekCell {
  monday: IsoDate;
  /** "17.–23." */
  span: string;
  free: boolean;
  mark: Mark;
  words: readonly string[];
}

/** So many rows leave the dates under the poster on the first screen. */
const ROWS = 4;

/** What it is called when lectures go on after a break, or begin with a semester. */
const backWords = (day: Day) => (day.pause && day.pause !== "Vorlesungsfrei" ? ["weiter", "los"] : ["Beginn", "Start"]);

function markOf(
  item: { exam: boolean; deadline: boolean; back: boolean; due: boolean },
  now: boolean,
  holiday: string | null,
): Mark {
  if (item.exam) return "exam";
  if (item.deadline) return "deadline";
  if (item.back) return "back";
  if (now) return "today";
  if (item.due) return "due";
  return holiday ? "holiday" : null;
}

function wordsOf(mark: Mark, day: Day, holiday: string | null): string[] {
  switch (mark) {
    case "exam":
      return ["Prüfung", "Prüf."];
    case "deadline":
    case "due":
      return ["Frist"];
    case "back":
      return backWords(day);
    case "today":
      return ["heute"];
    default:
      return holiday ? [holiday] : [];
  }
}

/**
 * Whole weeks from today's on, days gone by empty, to the end of the week it goes on in; one more where the next exam lies there,
 * so its day stands in the picture. Null where the days are too many (`Day.weeks`).
 */
export function dayRows(day: Day, extend: boolean): (DayCell | null)[][] | null {
  if (!day.horizon.length) return null;
  const monday = mondayOf(day.today);
  const rowOf = (date: IsoDate) => Math.floor(daysBetween(monday, date) / 7);
  const least = rowOf(day.date) + 1;
  const wanted = [day.exam, day.deadline].flatMap((item) => (item ? [rowOf(item.date) + 1] : []));
  const rows = extend ? Math.max(least, ...wanted.filter((count) => count <= ROWS)) : least;
  return Array.from({ length: rows }, (_, row) =>
    Array.from({ length: 7 }, (_none, i) => {
      const date = addDays(monday, row * 7 + i);
      if (date < day.today) return null;
      const item = day.dayOf(date);
      const mark = markOf(item, date === day.today, item.holiday);
      return { ...item, mark, words: wordsOf(mark, day, item.holiday) };
    }),
  );
}

/** The weeks between two semesters by the month their Monday lies in. */
export function monthRows(day: Day): { month: string; weeks: WeekCell[] }[] {
  const rows: { month: string; weeks: WeekCell[] }[] = [];
  const now = mondayOf(day.today);
  for (const week of day.weeks) {
    const month = monthShort(Number(week.monday.slice(5, 7)));
    const mark = markOf(week, week.monday === now, null);
    const dayNumber = (date: IsoDate) => `${Number(date.slice(8))}.`;
    const cell = {
      monday: week.monday,
      span: `${dayNumber(week.monday)}–${dayNumber(addDays(week.monday, 6))}`,
      free: week.free,
      mark,
      words: wordsOf(mark, day, null),
    };
    const last = rows[rows.length - 1];
    if (last?.month === month) last.weeks.push(cell);
    else rows.push({ month, weeks: [cell] });
  }
  return rows;
}

/** The calendar in a sentence for VoiceOver: only what is marked, the rest is free. */
export function spokenCalendar(day: Day, extend: boolean): string {
  const said = [
    day.deadline ? { date: day.deadline.date, text: day.deadline.title } : null,
    day.exam ? { date: day.exam.date, text: day.exam.title } : null,
    { date: day.date, text: day.lead?.name ?? "" },
  ]
    .filter((item) => item !== null)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    .map((item) => `${shortDate(item.date, day.today)} ${item.text}`);
  const due = (dayRows(day, extend) ?? [])
    .flat()
    .flatMap((cell) => (cell?.due ? [shortDate(cell.date, day.today)] : []));
  const weeks = day.weeks.flatMap((week) => (week.due ? [`Woche ab ${shortDate(week.monday, day.today)}`] : []));
  const more = [...due, ...weeks];
  return `Kalender: ${[...said, ...(more.length ? [`weitere Fristen ${more.join(", ")}`] : [])].join(", ")}`;
}
