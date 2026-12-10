/**
 * A shared time axis for windows drawn as bars (Anmeldungen): from a little before today, so "heute" never sits on the edge, to
 * the last window's end, at most half a year ahead. Positions are shares of the axis width, 0 to 1, by whole days.
 */
import { addDays, daysBetween, parseIsoDate, type IsoDate } from "@studium-autopilot/core";

export interface TimeAxis {
  start: IsoDate;
  /** The last day, inclusive. */
  end: IsoDate;
  /** Where each first of a month falls, with its month (1–12). */
  months: readonly { at: number; month: number }[];
  /** The start of today. */
  today: number;
}

/**
 * A window on the axis: its first day and the day it closes, either unknown. A `Registration` is one: its `closes` is also the
 * end of a talk's window that names only its opening, which `until` leaves open (its bar ran to the axis' end, review 21.11.).
 */
export interface AxisWindow {
  from?: IsoDate;
  closes?: IsoDate;
}

export interface AxisBar {
  from: number;
  to: number;
  /** Began before the axis, or no opening day is known: drawn open on the left. */
  openStart: boolean;
  /** Ends after the axis, or no closing day is known: drawn open on the right. */
  openEnd: boolean;
}

/** Days shown before today at least, and at most for a window that opened long ago. */
const BEFORE_MIN = 7;
const BEFORE_MAX = 28;
const AHEAD_MAX = 182;
/** The shortest axis: a few short windows shouldn't each span a third of the width. */
const SPAN_MIN = 56;

export function timeAxis(windows: readonly AxisWindow[], today: IsoDate): TimeAxis {
  const firsts = windows.map((w) => w.from ?? w.closes).filter((d): d is IsoDate => d !== undefined);
  const lasts = windows.map((w) => w.closes ?? w.from).filter((d): d is IsoDate => d !== undefined);
  const earliest = firsts.reduce((a, b) => (b < a ? b : a), addDays(today, -BEFORE_MIN));
  const start = earliest < addDays(today, -BEFORE_MAX) ? addDays(today, -BEFORE_MAX) : earliest;
  const latest = lasts.reduce((a, b) => (b > a ? b : a), addDays(start, SPAN_MIN - 1));
  const end = latest > addDays(today, AHEAD_MAX) ? addDays(today, AHEAD_MAX) : latest;
  const days = daysBetween(start, end) + 1;
  const at = (day: IsoDate) => daysBetween(start, day) / days;
  const months: { at: number; month: number }[] = [];
  const first = parseIsoDate(start);
  if (first) {
    for (let index = first.year * 12 + first.month - 1; ; index++) {
      const year = Math.floor(index / 12);
      const month = (index % 12) + 1;
      const day = `${year}-${String(month).padStart(2, "0")}-01`;
      if (day > end) break;
      if (day >= start) months.push({ at: at(day), month });
    }
  }
  return { start, end, months, today: at(today) };
}

/**
 * The months named over the axis: each first of a month where it falls, and before them the month the axis begins in, at 0, where
 * the axis begins after that month's first day (a bar from 15.10. under an axis whose first name was "Nov": review o2).
 */
export function axisMonths(axis: TimeAxis): { at: number; month: number }[] {
  const start = parseIsoDate(axis.start);
  return start && start.day !== 1 ? [{ at: 0, month: start.month }, ...axis.months] : [...axis.months];
}

/**
 * The labels a head `width` pt wide has room for (`month`, `today`: a label's width with its inset; `gap`: the clear space
 * around "heute"): each month where it ends before the next one and the edge, and "heute" on the months' line only where no
 * month comes within `gap` of it, else on a line of its own under them. Months never give way to "heute": a phone's "Nov"
 * ended 4 pt before it and the two read as one word (review o3).
 */
export function axisLabels(
  axis: TimeAxis,
  width: number,
  room: { month: number; today: number; gap: number },
): { months: { at: number; month: number }[]; todayBelow: boolean } {
  const labels = axisMonths(axis);
  const months = labels.filter((m, i) => {
    const end = m.at * width + room.month;
    const next = labels[i + 1];
    return end <= width && (next === undefined || end <= next.at * width);
  });
  const from = axis.today * width - room.gap;
  const to = axis.today * width + room.today + room.gap;
  const todayBelow = months.some((m) => m.at * width < to && m.at * width + room.month > from);
  return { months, todayBelow };
}

/** A window on the axis, from the start of its first day to the end of its last, cut at the axis' edges. */
export function axisBar(axis: TimeAxis, window: AxisWindow): AxisBar {
  const days = daysBetween(axis.start, axis.end) + 1;
  const clamp = (share: number) => Math.min(1, Math.max(0, share));
  const from = window.from === undefined ? 0 : clamp(daysBetween(axis.start, window.from) / days);
  const to = window.closes === undefined ? 1 : clamp((daysBetween(axis.start, window.closes) + 1) / days);
  return {
    from,
    to: Math.max(to, from),
    openStart: window.from === undefined || window.from < axis.start,
    openEnd: window.closes === undefined || window.closes > axis.end,
  };
}
