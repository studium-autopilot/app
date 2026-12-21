/**
 * "Diese Woche laut ILIAS": the rows of a course page's tables that name a day, so the app can mark this week's. Teachers write
 * the week plan as a table ("Woche | Datum | Vorlesung | Übung"); a row is dated by the first day in its first three cells:
 * "12.10.2026", "12.10.26", "12.10.", or a range "12.10. - 16.10." ("–", "bis"); "Woche 12.10.26" is the week from that day,
 * seven days (it read as one day, Monday, beside an exercise's "12.10. - 17.10." of the same week). Formats as measured on the S100 and S110 pages
 * (05.11.2026); on 09.11.2026 the rule dated 16 of their 20 and 30 of their 35 rows, and the rest were heads and number cells.
 * A day without a year takes the year that puts it nearest to the day the page was read. A range of more than 31
 * days ("Vorlesungszeit 12.10. – 06.02.") is no week's row.
 */
import { addDays, daysBetween, daysInMonth, isoFromParts, mondayOf, type IsoDate } from "@studium-autopilot/core";
import type { PageBlock, PageLines } from "../ilias/coursePage";

export interface DatedRow {
  /** The table among the page's tables in reading order, tables inside boxes included; 0-based. */
  table: number;
  /** The row in that table's `rows`. */
  row: number;
  /** The cell the day or range is in, among the row's first three. */
  cell: number;
  from: IsoDate;
  to: IsoDate;
}

const DAY = /(\d{1,2})\.\s?(\d{1,2})\.(?:\s?(\d{4}|\d{2})(?!\d))?/g;
const RANGE_GAP = /^\s*(?:-|–|—|bis)\s*$/;
const MAX_RANGE_DAYS = 31;
/** The cells a week plan puts its date in: number, date, then the topic. */
const DATE_CELLS = 3;

interface Found {
  day: number;
  month: number;
  year: number | null;
  start: number;
  end: number;
}

/** The first two days written in `text`, not counting digits inside a longer number ("1.2.3"). */
function daysIn(text: string): Found[] {
  const found: Found[] = [];
  for (const match of text.matchAll(DAY)) {
    if (/[\d.]/.test(text.charAt(match.index - 1)) || /\d/.test(text.charAt(match.index + match[0].length))) continue;
    const year = match[3] ?? "";
    found.push({
      day: Number(match[1]),
      month: Number(match[2]),
      year: year === "" ? null : year.length === 2 ? 2000 + Number(year) : Number(year),
      start: match.index,
      end: match.index + match[0].length,
    });
    if (found.length === 2) break;
  }
  return found;
}

/** The date, or with `year` null the one of the years around `near` that is nearest to it. */
function dateOf(year: number | null, month: number, day: number, near: IsoDate): IsoDate | null {
  const base = Number(near.slice(0, 4));
  let best: IsoDate | null = null;
  for (const candidate of year === null ? [base - 1, base, base + 1] : [year]) {
    if (month < 1 || month > 12 || day < 1 || day > daysInMonth(candidate, month)) continue;
    const date = isoFromParts(candidate, month, day);
    if (best === null || Math.abs(daysBetween(near, date)) < Math.abs(daysBetween(near, best))) best = date;
  }
  return best;
}

/** A time written right after the year, as one real week plan has it ("3.2.202714:00 - 16:00"). */
const GLUED_TIME = /(\d{1,2}\.\s?\d{1,2}\.\d{4})(?=\d{1,2}:\d{2})/g;

function rangeOf(cell: string, readOn: IsoDate): { from: IsoDate; to: IsoDate } | null {
  const text = cell.replace(GLUED_TIME, "$1 ");
  const [first, second] = daysIn(text);
  if (!first) return null;
  const range = second !== undefined && RANGE_GAP.test(text.slice(first.end, second.start)) ? second : null;
  const from = dateOf(first.year ?? range?.year ?? null, first.month, first.day, readOn);
  if (from === null) return null;
  if (!range) return { from, to: /\bwoche\b/i.test(text) ? addDays(from, 6) : from };
  const fromYear = Number(from.slice(0, 4));
  const to = dateOf(
    range.year ?? (range.month < first.month ? fromYear + 1 : fromYear),
    range.month,
    range.day,
    readOn,
  );
  return to && to >= from && daysBetween(from, to) <= MAX_RANGE_DAYS ? { from, to } : null;
}

const cellText = (cell: PageLines) => cell.filter((line): line is string => line !== null).join(" ");

/** Every table row of the page that names a day or a range, in page order. */
export function datedRows(blocks: readonly PageBlock[], readOn: IsoDate): DatedRow[] {
  const rows: DatedRow[] = [];
  let table = 0;
  const visit = (list: readonly PageBlock[]): void => {
    for (const block of list) {
      if (block.kind === "box") visit(block.blocks);
      if (block.kind !== "table") continue;
      block.rows.forEach((cells, row) => {
        for (const [cell, lines] of cells.slice(0, DATE_CELLS).entries()) {
          const range = rangeOf(cellText(lines), readOn);
          if (range) return void rows.push({ table, row, cell, ...range });
        }
      });
      table++;
    }
  };
  visit(blocks);
  return rows;
}

/** The rows whose day or range touches the week, Monday to Sunday, that `date` is in. */
export function rowsInWeek(rows: readonly DatedRow[], date: IsoDate): DatedRow[] {
  const monday = mondayOf(date);
  const sunday = addDays(monday, 6);
  return rows.filter((row) => row.from <= sunday && row.to >= monday);
}
