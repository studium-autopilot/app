/**
 * The season card's axis line under its lanes: each month's name right of its hairline, never anywhere else (review 06.12.: moved
 * past "heute", "Dez" stood 120 pt right of its line and "Apr" three weeks into April), and "heute" under today's line. "heute"
 * takes the place, right of its line, centred on it or left of it, that hides the fewest names; a name it covers is left out,
 * never two and never the only one. Where every place would, "heute" gets a line of its own under the months.
 */

export interface AxisSizes<M> {
  /** A month name's width, as laid out. */
  month: (month: M) => number;
  today: number;
  /** A label stands this far right of its line. */
  inset: number;
  /** The clear space between two labels. */
  gap: number;
}

export interface AxisLine<M> {
  todayLeft: number;
  /** 0: among the months; 1: on a line of its own under them. */
  todayRow: 0 | 1;
  /** The month names shown, each with its left edge: its hairline plus the inset. */
  months: { month: M; left: number }[];
}

export function axisLabels<M extends { at: number }>(
  months: readonly M[],
  today: number,
  width: number,
  sizes: AxisSizes<M>,
): AxisLine<M> {
  // Each name right of its line; one that would run into the next month's name has no room at this width and text size.
  const own = months
    .map((month, i) => ({
      month,
      left: month.at * width + sizes.inset,
      end: (months[i + 1]?.at ?? 1) * width + (months[i + 1] ? sizes.inset - sizes.gap : 0),
    }))
    .filter(({ month, left, end }) => left + sizes.month(month) <= end)
    .map(({ month, left }) => ({ month, left }));
  const line = today * width;
  const inside = (left: number) => Math.max(0, Math.min(width - sizes.today, left));
  const clear = (todayLeft: number) =>
    own.filter(
      ({ month, left }) =>
        left + sizes.month(month) + sizes.gap <= todayLeft || left >= todayLeft + sizes.today + sizes.gap,
    );
  // Right of the line as the months stand, centred, left of it: the first that hides the fewest.
  const best = [line + sizes.inset, line - sizes.today / 2, line - sizes.inset - sizes.today]
    .map(inside)
    .map((todayLeft) => ({ todayLeft, todayRow: 0 as const, months: clear(todayLeft) }))
    .reduce((a, b) => (b.months.length > a.months.length ? b : a));
  const hidden = own.length - best.months.length;
  return hidden === 0 || (hidden === 1 && own.length > 1)
    ? best
    : { todayLeft: inside(line - sizes.today / 2), todayRow: 1, months: own };
}
