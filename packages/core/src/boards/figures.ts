/** Every number a board shows, worked out from its entries on the device. */
import {
  addDays,
  compareIsoDate,
  daysBetween,
  isoFromParts,
  mondayOf,
  parseIsoDate,
  type IsoDate,
} from "../time/isoDate";
import type { BoardEntry, BoardFigure, Bucket, ChartBlock, Fold, Span } from "./types";

function spanStart(span: Span, today: IsoDate): IsoDate | null {
  if (span === "today") return today;
  if (span === "week") return mondayOf(today);
  return span === "month" ? bucketStart("month", today) : null;
}

function bucketStart(by: Bucket, date: IsoDate): IsoDate {
  if (by === "day") return date;
  if (by === "week") return mondayOf(date);
  const parts = parseIsoDate(date);
  return parts ? isoFromParts(parts.year, parts.month, 1) : date;
}

const previousBucket = (by: Bucket, start: IsoDate): IsoDate =>
  by === "week" ? addDays(start, -7) : bucketStart(by, addDays(start, -1));

/** Oldest first; entries of one day in the order they were made, which their ids carry. */
export function byDate(entries: readonly BoardEntry[]): BoardEntry[] {
  return [...entries].sort((a, b) => compareIsoDate(a.date, b.date) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** `entries` oldest first. Counting nothing is 0; the largest or last of nothing is no number at all. */
function folded(entries: readonly BoardEntry[], fold: Fold, field: string | undefined): number | null {
  if (fold === "count") return entries.length;
  if (fold === "days") return new Set(entries.map((entry) => entry.date)).size;
  const values = entries.flatMap((entry) => {
    const value = field === undefined ? undefined : entry.values[field];
    return typeof value === "number" ? [value] : [];
  });
  // Ten times 0.1 is 1, not 0.9999999999999999: a goal of 1 is reached.
  const exact = (value: number) => Math.round(value * 1e6) / 1e6;
  const sum = exact(values.reduce((total, value) => total + value, 0));
  if (fold === "sum") return sum;
  if (!values.length) return null;
  if (fold === "max") return values.reduce((most, value) => Math.max(most, value));
  return fold === "avg" ? exact(sum / values.length) : values[values.length - 1]!;
}

export function figureValue(figure: BoardFigure, entries: readonly BoardEntry[], today: IsoDate): number | null {
  const start = spanStart(figure.over ?? "all", today);
  const counted = byDate(entries).filter(
    (entry) =>
      countsFor(figure, entry) &&
      compareIsoDate(entry.date, today) <= 0 &&
      (start === null || compareIsoDate(entry.date, start) >= 0),
  );
  return folded(counted, figure.fold, figure.field);
}

/** Whether an entry counts for the figure, whatever its span. */
const countsFor = (figure: BoardFigure, entry: BoardEntry): boolean =>
  entry.log === figure.log && (!figure.where || entry.values[figure.where.field] === figure.where.is);

/** The days of this week, Monday first, on which something counts for the figure: "training this week" day by day. */
export function weekMarks(figure: BoardFigure, entries: readonly BoardEntry[], today: IsoDate): boolean[] {
  const days = new Set(entries.filter((entry) => countsFor(figure, entry)).map((entry) => entry.date));
  const monday = mondayOf(today);
  return Array.from({ length: 7 }, (_, day) => days.has(addDays(monday, day)));
}

/** Whether two figures say the same number, whatever they call it: the page's headline isn't repeated under it. */
export const sameFigure = (a: BoardFigure, b: BoardFigure): boolean =>
  a.log === b.log &&
  a.fold === b.fold &&
  a.field === b.field &&
  (a.over ?? "all") === (b.over ?? "all") &&
  a.where?.field === b.where?.field &&
  a.where?.is === b.where?.is;

export interface ChartPoint {
  /** The bucket's first day. */
  start: IsoDate;
  /** Null: nothing was recorded, and the fold has no number for that. */
  value: number | null;
}

export const CHART_POINTS: Readonly<Record<Bucket, number>> = { day: 14, week: 12, month: 12 };
/** A line joins what was measured, however far apart: this many points at most. */
export const LINE_POINTS = 20;

/** Bars stand for every bucket up to now, the empty ones too; a line has a point only where something was recorded. */
export function chartPoints(
  chart: ChartBlock,
  entries: readonly BoardEntry[],
  today: IsoDate,
  option?: string,
): ChartPoint[] {
  const buckets = new Map<IsoDate, BoardEntry[]>();
  for (const entry of byDate(entries)) {
    if (entry.log !== chart.log || compareIsoDate(entry.date, today) > 0) continue;
    if (chart.split !== undefined && option !== undefined && entry.values[chart.split] !== option) continue;
    const start = bucketStart(chart.by, entry.date);
    buckets.set(start, [...(buckets.get(start) ?? []), entry]);
  }
  const point = (start: IsoDate): ChartPoint => ({
    start,
    value: folded(buckets.get(start) ?? [], chart.fold, chart.field),
  });
  if (chart.shape === "line")
    return [...buckets.keys()]
      .map(point)
      .filter((p) => p.value !== null)
      .slice(-LINE_POINTS);
  const starts: IsoDate[] = [bucketStart(chart.by, today)];
  while (starts.length < CHART_POINTS[chart.by]) starts.unshift(previousBucket(chart.by, starts[0]!));
  return starts.map(point);
}

/** Entries per day for the last `days` days, today last. */
export function dayCounts(entries: readonly BoardEntry[], log: string, today: IsoDate, days: number): number[] {
  const counts = Array.from({ length: days }, () => 0);
  for (const entry of entries) {
    const index = days - 1 - daysBetween(entry.date, today);
    if (entry.log === log && index >= 0 && index < days) counts[index]! += 1;
  }
  return counts;
}
