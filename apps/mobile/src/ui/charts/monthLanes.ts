/**
 * Where the month grid draws its entries in one week: a period (Orientierungswochen, a Klausurphase) as one bar across its days,
 * a single date as a chip in its day, each in a lane, as Apple's and Google's calendars do. Periods take the lanes first, so a
 * bar stays straight across the week; the singles fill what is left of their day. A day with more than fits shows "+n" in its
 * last lane instead, and a bar crossing that lane is cut there.
 */
import { addDays, mondayOf, type IsoDate } from "@studium-autopilot/core";
import type { ChipKind } from "./EventChip";

export interface MonthEntry {
  id: string;
  kind: ChipKind;
  label: string;
  /** A shorter form of `label` (the name without its subtitle), for a cell too narrow for `label` in two lines (`chipText`). */
  short?: string;
  first: IsoDate;
  /** The last day; a period when after `first`. */
  last: IsoDate;
  /** Start time of a single date, for the chip where the cell is wide. */
  minute?: number;
}

export type LanePiece =
  | { kind: "entry"; entry: MonthEntry; from: number; span: number; continuesLeft: boolean; continuesRight: boolean }
  | { kind: "more"; from: number; count: number }
  | { kind: "gap"; from: number; span: number };

export interface WeekLanes {
  /** `lanes` rows, each covering the seven columns from Monday. */
  rows: LanePiece[][];
}

const ORDER: Readonly<Record<ChipKind, number>> = { exam: 0, deadline: 1, uni: 2, event: 3 };

const isPeriod = (entry: MonthEntry) => entry.last > entry.first;

/** Lays out one week (`monday` and the six days after it) in at most `lanes` lanes. */
export function weekLanes(monday: IsoDate, entries: readonly MonthEntry[], lanes: number): WeekLanes {
  const days = [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(monday, i));
  const sunday = days[6] ?? monday;
  const column = (day: IsoDate) => days.indexOf(day);
  const placed: { entry: MonthEntry; from: number; to: number; lane: number }[] = [];
  const taken: boolean[][] = [];
  const free = (lane: number, from: number, to: number) => {
    for (let c = from; c <= to; c++) if (taken[lane]?.[c]) return false;
    return true;
  };
  const place = (entry: MonthEntry, from: number, to: number) => {
    let lane = 0;
    while (!free(lane, from, to)) lane++;
    const row = (taken[lane] ??= []);
    for (let c = from; c <= to; c++) row[c] = true;
    placed.push({ entry, from, to, lane });
  };

  const periods = entries
    .filter((e) => isPeriod(e) && e.first <= sunday && e.last >= monday)
    .map((entry) => ({
      entry,
      from: entry.first < monday ? 0 : column(entry.first),
      to: entry.last > sunday ? 6 : column(entry.last),
    }))
    .sort(
      (a, b) =>
        a.from - b.from ||
        b.to - b.from - (a.to - a.from) ||
        ORDER[a.entry.kind] - ORDER[b.entry.kind] ||
        compare(a.entry.label, b.entry.label),
    );
  for (const p of periods) place(p.entry, p.from, p.to);
  const singles = entries
    .filter((e) => !isPeriod(e) && column(e.first) >= 0)
    .sort(
      (a, b) =>
        compare(a.first, b.first) ||
        ORDER[a.kind] - ORDER[b.kind] ||
        (a.minute ?? -1) - (b.minute ?? -1) ||
        compare(a.label, b.label),
    );
  for (const s of singles) place(s, column(s.first), column(s.first));

  // A day with anything below the last lane shows "+n" there, counting the last lane's entry too.
  const more = days.map((_, c) =>
    placed.some((p) => p.lane >= lanes && p.from <= c && c <= p.to)
      ? placed.filter((p) => p.lane >= lanes - 1 && p.from <= c && c <= p.to).length
      : 0,
  );

  const rows: LanePiece[][] = [];
  for (let lane = 0; lane < lanes; lane++) {
    const cells: (MonthEntry | "more" | null)[] = days.map((_, c) => {
      if (lane === lanes - 1 && (more[c] ?? 0) > 0) return "more";
      return placed.find((p) => p.lane === lane && p.from <= c && c <= p.to)?.entry ?? null;
    });
    const row: LanePiece[] = [];
    for (let c = 0; c < 7;) {
      const cell = cells[c] ?? null;
      let end = c;
      while (end + 1 < 7 && cell !== "more" && cells[end + 1] === cell) end++;
      if (cell === "more") row.push({ kind: "more", from: c, count: more[c] ?? 0 });
      else if (cell === null) row.push({ kind: "gap", from: c, span: end - c + 1 });
      else {
        const firstDay = days[c] ?? monday;
        const lastDay = days[end] ?? sunday;
        row.push({
          kind: "entry",
          entry: cell,
          from: c,
          span: end - c + 1,
          continuesLeft: cell.first < firstDay,
          continuesRight: cell.last > lastDay,
        });
      }
      c = end + 1;
    }
    rows.push(row);
  }
  return { rows };
}

/** A week's sizes in points as the month grid draws them. */
export interface WeekSizes {
  /** The day's number above the lanes. */
  top: number;
  /** A line of a chip's text. */
  line: number;
  /** What a chip adds to its lines: padding and frame. */
  chipPad: number;
  /** The gap under every lane. */
  gap: number;
  /** Under the last lane. */
  bottom: number;
  /** A quiet week's height. */
  minHeight: number;
}

/**
 * A week's height as the grid draws it: the day's number, then each lane up to the last with something in it, as tall as its
 * tallest chip (`linesOf`; "+n" one line) with the gap under it; at least `minHeight`.
 */
export function weekHeight(
  rows: readonly LanePiece[][],
  linesOf: (piece: Extract<LanePiece, { kind: "entry" }>) => number,
  sizes: WeekSizes,
): number {
  const used = rows.reduce((n, row, i) => (row.some((piece) => piece.kind !== "gap") ? i + 1 : n), 0);
  let height = sizes.top + sizes.bottom;
  for (const row of rows.slice(0, used)) {
    const lines = Math.max(1, ...row.map((piece) => (piece.kind === "entry" ? linesOf(piece) : 1)));
    height += lines * sizes.line + sizes.chipPad + sizes.gap;
  }
  return Math.max(sizes.minHeight, height);
}

/** Lanes of an iPad's week: three as Obsidian drew them, two where three would push the day's list off the first screen. */
export const MOST_LANES = 3;
export const FEWEST_LANES = 2;

/**
 * How many lanes the month's weeks get (orchestrator, 12.11.): three, as in Obsidian, where the month drawn with three
 * (`monthHeight`, the busy weeks deciding) fits `available`, the height its weeks may take while the selected day's line and
 * its first rows stay on the first screen; else two, a fuller day's rest behind "+n", which opens the day on a tap. Philip may
 * overrule it.
 */
export function laneCount(monthHeight: (lanes: number) => number, available: number): number {
  return monthHeight(MOST_LANES) <= available ? MOST_LANES : FEWEST_LANES;
}

/** The Mondays of a month's grid: from the week of the 1st, four to six weeks, as far as the month's days reach. */
export function monthWeeks(year: number, month: number): IsoDate[] {
  const first = `${year}-${String(month).padStart(2, "0")}-01`;
  const weeks: IsoDate[] = [];
  for (let monday = mondayOf(first); weeks.length < 6; monday = addDays(monday, 7)) {
    const days = [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(monday, i));
    if (weeks.length >= 4 && !days.some((day) => day.slice(0, 7) === first.slice(0, 7))) break;
    weeks.push(monday);
  }
  return weeks;
}

/** The kinds of the entries on any day from `first` to `last`, each once, exams first: what a month's legend names. */
export function kindsBetween(first: IsoDate, last: IsoDate, entries: readonly MonthEntry[]): ChipKind[] {
  const kinds = new Set(entries.filter((e) => e.first <= last && e.last >= first).map((e) => e.kind));
  return [...kinds].sort((a, b) => ORDER[a] - ORDER[b]);
}

/** The kinds on a day, each once, the most important first: a phone's month draws them as dots, too narrow for titles. */
export function kindsOn(day: IsoDate, entries: readonly MonthEntry[]): ChipKind[] {
  const kinds = new Set(entries.filter((e) => e.first <= day && day <= e.last).map((e) => e.kind));
  return [...kinds].sort((a, b) => ORDER[a] - ORDER[b]);
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
