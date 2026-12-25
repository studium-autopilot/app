/**
 * The calendar the board carries until lectures go on: by the day in a break, by the week between two semesters. What a day
 * holds is written under it, so a label may be wider than its day; `placeLabels` says where each one stands.
 */
import { addDays, daysBetween, mondayOf, type IsoDate } from "@studium-autopilot/core";
import { dayOfMonth, monthName, monthShort, textWidth, time, weekdayShort } from "../../../../ui/text";
import type { Block, Day, HorizonDay, HorizonWeek } from "../dayTypes";
import { LINE, setLines } from "./cells";
import { nameForms } from "../nameForms";
import { roomLine } from "./roomLine";

export interface CalendarCell {
  key: string;
  text: string;
  /** The month beside its first day drawn. */
  month: string | null;
  past: boolean;
  today: boolean;
  /** The day it goes on. */
  back: boolean;
  /** The colours of its classes. */
  classes: readonly string[];
}

export interface CalendarLabel {
  key: string;
  column: number;
  /** The day it belongs to, for the list a row without the room for its labels writes instead. */
  day: string;
  text: string;
  /** In its place where the row has no room for it. */
  short?: string;
  tone: "ink" | "soft" | "amber" | "exam";
  open?: () => void;
}

export interface CalendarRow {
  key: string;
  /** The month of a row of weeks. */
  head: string | null;
  cells: readonly CalendarCell[];
  labels: readonly CalendarLabel[];
}

/** So many weeks at most: an exam further away stands on the ledge alone. */
const MOST_ROWS = 5;

/** "08:00 Quant. Methoden, Kupferbau, HS 21": what it goes on with. */
export function backText(lead: Block): string {
  const name = lead.timed ? `${time(lead.start)} ${lead.name}` : lead.name;
  return [name, roomLine(lead.door) ?? lead.place, lead.state, lead.unsure ? "je nach Gruppe" : null]
    .filter(Boolean)
    .join(", ");
}

interface Span {
  key: string;
  column: number;
  day: string;
  from: IsoDate;
  to: IsoDate;
}

/** What is written under a day or a week; the day it goes on first, its lead may itself be the exam. */
function labelsOf(
  day: Day,
  marks: Pick<HorizonDay, "deadline" | "exam" | "due"> & { dueFor?: string | null },
  back: boolean,
  { from, to, ...at }: Span,
): CalendarLabel[] {
  const { lead, deadline, exam } = day;
  const labels: CalendarLabel[] = [];
  const add = (key: string, text: string, tone: CalendarLabel["tone"], open?: () => void) =>
    labels.push({ ...at, key: `${at.key}${key}`, text, tone, ...(open ? { open } : {}) });
  if (back && lead) add("back", backText(lead), lead.exam ? "exam" : "ink", lead.open);
  if (marks.deadline && deadline) add("deadline", deadline.title, "amber", deadline.open);
  // Only the next exam is known by its name.
  if (exam && exam.date >= from && exam.date <= to) add("exam", exam.title, "exam", exam.open);
  else if (marks.exam && !(back && lead?.exam)) add("exam", "Prüfung", "exam");
  if (marks.due && !marks.deadline) {
    const [, first] = nameForms(marks.dueFor ?? "");
    const of = first ?? marks.dueFor;
    labels.push({ ...at, key: `${at.key}due`, text: of ? `Frist ${of}` : "Frist", short: "Frist", tone: "amber" });
  }
  return labels;
}

export function dayRows(day: Day): CalendarRow[] {
  const first = mondayOf(day.today);
  const weekOf = (date: IsoDate) => Math.floor(daysBetween(first, date) / 7) + 1;
  // On to the next exam's week where it isn't far behind the day it goes on.
  const until = Math.max(weekOf(day.date), day.exam ? weekOf(day.exam.date) : 0);
  const rows = until <= MOST_ROWS ? until : weekOf(day.date);
  return Array.from({ length: rows }, (_, week) => {
    const labels: CalendarLabel[] = [];
    const cells = Array.from({ length: 7 }, (_, column): CalendarCell => {
      const date = addDays(first, week * 7 + column);
      const info = day.dayOf(date);
      const past = date < day.today;
      const back = date === day.date;
      if (!past) {
        const at = { key: date, column, day: `${weekdayShort(date)} ${dayOfMonth(date)}.` };
        const found = labelsOf(day, info, back, { ...at, from: date, to: date });
        if (!found.length && date === day.today) found.push({ ...at, text: "heute", tone: "soft" });
        else if (!found.length && info.holiday) found.push({ ...at, text: info.holiday, tone: "soft" });
        labels.push(...found);
      }
      return {
        key: date,
        text: dayOfMonth(date),
        month: dayOfMonth(date) === "1" ? monthShort(Number(date.slice(5, 7))) : null,
        past,
        today: date === day.today,
        back,
        classes: past ? [] : [...new Set(info.classes)],
      };
    });
    return { key: addDays(first, week * 7), head: null, cells, labels };
  });
}

/** Between two semesters: a row per month, its weeks by their Mondays. */
export function weekRows(day: Day): CalendarRow[] {
  const months = new Map<string, HorizonWeek[]>();
  for (const week of day.weeks) {
    const month = week.monday.slice(0, 7);
    months.set(month, [...(months.get(month) ?? []), week]);
  }
  return [...months].map(([month, weeks]) => {
    const labels: CalendarLabel[] = [];
    const cells = weeks.map((week, column): CalendarCell => {
      const today = week.monday === mondayOf(day.today);
      const at = { key: week.monday, column, day: `ab ${dayOfMonth(week.monday)}.` };
      const found = labelsOf(day, week, week.back, { ...at, from: week.monday, to: addDays(week.monday, 6) });
      if (!found.length && today) found.push({ ...at, text: "diese Woche", tone: "soft" });
      labels.push(...found);
      return {
        key: week.monday,
        text: `${dayOfMonth(week.monday)}.`,
        month: null,
        past: false,
        today,
        back: week.back,
        classes: week.classes,
      };
    });
    return { key: month, head: monthName(Number(month.slice(5))), cells, labels };
  });
}

export interface PlacedLabel extends CalendarLabel {
  left: number;
  width: number;
  lines: readonly string[];
}

const GAP = 8;
const LINES = 2;
/** So a font a little wider than the estimate still has its line. */
const SLACK = 1.06;

/**
 * Each label centred under its day, moved in from the board's edge and off its neighbours, on up to two lines; null where one of
 * them has no room that way (large text, several on one day): the row then lists them under each other.
 */
export function placeLabels(
  labels: readonly CalendarLabel[],
  cell: number,
  width: number,
  scale: number,
): PlacedLabel[] | null {
  return (
    placeAll(labels, cell, width, scale) ??
    placeAll(
      labels.map((label) => ({ ...label, text: label.short ?? label.text })),
      cell,
      width,
      scale,
    )
  );
}

function placeAll(labels: readonly CalendarLabel[], cell: number, width: number, scale: number): PlacedLabel[] | null {
  const placed: PlacedLabel[] = [];
  let from = 0;
  for (const [i, label] of labels.entries()) {
    const next = labels[i + 1];
    // Up to its neighbour's day, whose own label may need the room beside it.
    const to = next ? Math.max(from, next.column * cell - (next.column > label.column + 1 ? 0 : GAP / 2)) : width;
    if (next && next.column === label.column) return null;
    const room = to - from;
    const measure = (text: string) => textWidth(text, "semibold", LINE.fold.size) * scale * SLACK;
    const one = measure(label.text) <= room;
    // Two lines as even as the words allow, so a long name stays near its day.
    const lines =
      one && measure(label.text) <= 2 * cell
        ? [label.text]
        : setLines(label.text, Math.max(half(label.text, measure), cell) / scale, "fold");
    if (!lines || lines.length > LINES) return null;
    const own = Math.ceil(Math.max(...lines.map(measure)));
    if (own > room) return null;
    const centre = (label.column + 0.5) * cell;
    const left = Math.max(from, Math.min(centre - own / 2, to - own));
    placed.push({ ...label, left, width: own, lines });
    from = left + own + GAP;
  }
  return placed;
}

/** The width at which `text` takes two lines: its longer half at the best break. */
function half(text: string, measure: (text: string) => number): number {
  const words = text.split(" ");
  const whole = measure(text);
  return words
    .slice(1)
    .reduce(
      (best, _, i) =>
        Math.min(best, Math.max(measure(words.slice(0, i + 1).join(" ")), measure(words.slice(i + 1).join(" ")))),
      whole,
    );
}
