/**
 * The line under a day strip (`ExamDayStrip`): "heute" under today's cell, the months' short names, and where the cells are too
 * narrow for their numbers, the numbers of the exams' days and of the Mondays. Placed by an estimate of their width so no two
 * meet. Pure numbers.
 */
import { weekday } from "@studium-autopilot/core";
import { monthStarts, type StripDay } from "./examSeason";
import { monthShort } from "../text/format";

/** Room between two labels on the line. */
export const LINE_GAP = 8;
/**
 * Room a number keeps from its cell's edges, so two cells' numbers stand at least this twice plus the cells' gap apart: 6 pt,
 * as Prüfungen' Haupttermin on a phone (16 days, 20 pt cells) reads; a phone's three weeks (14 pt cells) left 2 pt.
 */
const CELL_AIR = 2;
/** Widths in small text (12 pt) at the default size, a little generous: tabular digits, capitals, narrow letters, the rest. */
const DIGIT = 7.4;

/** The width of `text` in small text at `scale`, a little more than iOS draws it, so labels err towards more room. */
export function smallWidth(text: string, scale: number): number {
  let width = 0;
  for (const c of text) width += /[0-9]/.test(c) ? DIGIT : /[A-ZÄÖÜ]/.test(c) ? 8 : /[iljftr.]/.test(c) ? 4.2 : 6.8;
  return Math.ceil(width * scale);
}

/**
 * Whether every cell holds its day's number with room on either side (a two-digit number at `scale`). Narrower, a phone's strip
 * of three weeks read as one string of digits ("1011121314", review o4); the cells then carry no numbers and the line under
 * the strip names some days.
 */
export function numbersInCells(cell: number, scale: number): boolean {
  return cell >= 2 * DIGIT * scale + 2 * CELL_AIR;
}

export interface LineLabel {
  text: string;
  /** Left edge from the strip's start; `width` the estimate it was placed by. */
  left: number;
  width: number;
  /** A day's number stands centred under its cell, "heute" and a month from its cell's left edge. */
  align: "left" | "center";
  kind: "today" | "month" | "mark" | "day";
}

export interface StripLineInput {
  days: readonly StripDay[];
  /** A cell's width and the gap between two. */
  cell: number;
  gap: number;
  /** The strip's width: every label stays inside it. */
  width: number;
  scale: number;
  /** "heute" and the months' names (Heute's strip, which runs across months). */
  months: boolean;
  /** The cells carry their numbers (`numbersInCells`); else the line names the exams' days and the Mondays. */
  inCells: boolean;
}

/**
 * The labels, by rank: "heute" under today's cell; each month's name from its first day, the strip's own first month only
 * when the strip doesn't begin today (Heute's head names today's date: "heute" ran into "Feb" under the same cell, review o4);
 * a month that would meet "heute" stands after it, and of two months that would meet the later stays. Without numbers in the
 * cells "heute" names today there too, then an exam's day and each Monday get their number where it keeps clear of the rest.
 */
export function stripLine(input: StripLineInput): LineLabel[] {
  const { days, cell, gap, width, scale, months, inCells } = input;
  if (width <= 0 || cell <= 0) return [];
  const at = (index: number) => index * (cell + gap);
  const inside = (left: number, w: number) => Math.max(0, Math.min(width - w, left));
  const today = days.findIndex((day) => day.today);
  const placed: LineLabel[] = [];
  const clear = (label: LineLabel) =>
    placed.every((p) => label.left >= p.left + p.width + LINE_GAP || label.left + label.width + LINE_GAP <= p.left);

  const heute =
    today >= 0 && (months || !inCells)
      ? leftLabel("heute", inside(at(today), smallWidth("heute", scale)), scale, "today")
      : null;
  if (heute) placed.push(heute);

  if (months) {
    const named = monthStarts(days)
      .filter(({ index }) => !(index === 0 && today === 0))
      .map(({ index, month }) => {
        const text = monthShort(month);
        const w = smallWidth(text, scale);
        let left = at(index);
        if (heute && left < heute.left + heute.width + LINE_GAP && left + w + LINE_GAP > heute.left)
          left = heute.left + heute.width + LINE_GAP;
        return leftLabel(text, inside(left, w), scale, "month");
      });
    named
      .filter((label, i) => !named.slice(i + 1).some((next) => next.left < label.left + label.width + LINE_GAP))
      .forEach((label) => {
        if (clear(label)) placed.push(label);
      });
  }

  if (!inCells) {
    const ranked = [
      ...days.flatMap((day, index) => (day.mark && !day.today ? [{ day, index, kind: "mark" as const }] : [])),
      ...days.flatMap((day, index) =>
        !day.mark && !day.today && weekday(day.date) === 1 ? [{ day, index, kind: "day" as const }] : [],
      ),
    ];
    for (const { day, index, kind } of ranked) {
      const text = String(Number(day.date.slice(8, 10)));
      const w = smallWidth(text, scale);
      const label: LineLabel = { text, left: inside(at(index) + cell / 2 - w / 2, w), width: w, align: "center", kind };
      if (clear(label)) placed.push(label);
    }
  }
  return placed.sort((a, b) => a.left - b.left);
}

function leftLabel(text: string, left: number, scale: number, kind: LineLabel["kind"]): LineLabel {
  return { text, left, width: smallWidth(text, scale), align: "left", kind };
}
