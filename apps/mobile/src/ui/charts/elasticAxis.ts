/**
 * A day's time axis that spends its height where something happens. Hours with an item stand at one scale, so a block's length
 * is its duration and two that overlap stand side by side; a longer stretch without any folds to a fixed height that says how
 * much time is free. A day from 08:00 to 21:15 fits a phone's screen that way, where an even axis scrolled past three empty hours.
 * It reaches over the whole `day` whatever the items use: a lone talk in the evening made an axis that began at 18:00.
 */
export interface AxisSpan {
  start: number;
  end: number;
}

/** A folded stretch: free from `from` to `to` (the items' own minutes), drawn from `top`, `height` high. */
export interface AxisGap {
  from: number;
  to: number;
  top: number;
  height: number;
}

export interface ElasticAxis {
  height: number;
  /** Points from the axis' top; a minute before or after it at its end. */
  y: (minute: number) => number;
  /** Whether the axis reaches over this minute, open or folded. */
  shows: (minute: number) => boolean;
  /** Points per minute, outside the folds. */
  perMinute: number;
  hours: readonly { minute: number; y: number }[];
  gaps: readonly AxisGap[];
}

export interface AxisSizes {
  /** The hours the axis shows at least, whole ones. Free, they fold; they stay open where `fill` holds them all, in
   * a low window at a smaller scale before they fold. */
  day: AxisSpan;
  /** Points per hour; with `fill` the least, save for a day with few dates. */
  hour: number;
  /** The hours share this height, up to `most` points each (an iPad's week down to the screen's end). */
  fill?: number;
  most?: number;
  /** A folded stretch's height. */
  gap?: number;
}

const HOUR = 60;
/** A stretch between two whole hours folds from this length on: shorter, the fold would save nothing. */
const FOLDS_FROM = 60;
const GAP = 30;
/** Points per hour a day may come down to before its free hours fold, where its dates alone would leave a low window half empty. */
const LEAST_OPEN = 24;

/** Whole hours that stand at the scale of the hours. */
interface Stretch {
  from: number;
  to: number;
}

const roundHours = ({ start, end }: AxisSpan): Stretch => {
  const from = Math.floor(start / HOUR) * HOUR;
  return { from, to: Math.max(from + HOUR, Math.ceil(end / HOUR) * HOUR) };
};

/** `parts` in order, those with less than a fold between them as one. */
function joined(parts: readonly Stretch[]): Stretch[] {
  const out: Stretch[] = [];
  for (const { from, to } of [...parts].sort((a, b) => a.from - b.from)) {
    const last = out[out.length - 1];
    if (last && from - last.to < FOLDS_FROM) last.to = Math.max(last.to, to);
    else out.push({ from, to });
  }
  return out;
}

const hoursOf = (stretches: readonly Stretch[]) => stretches.reduce((sum, one) => sum + (one.to - one.from) / HOUR, 0);

/** The axis of a day or, with every day's spans, of a week. */
export function elasticAxis(
  spans: readonly AxisSpan[],
  { day, hour, fill, most = hour, gap = GAP }: AxisSizes,
): ElasticAxis {
  const held = spans.map(roundHours);
  const open = joined([...held, { from: day.start, to: day.end }]);
  // Folded, the day keeps its first and last hour as points the free stretches reach to.
  const folded = joined([...held, ...[day.start, day.end].map((at) => ({ from: at, to: at }))]);
  const heightOf = (stretches: readonly Stretch[], scale: number) =>
    hoursOf(stretches) * scale + gap * (stretches.length - 1);
  const least = fill !== undefined && heightOf(folded, most) < fill ? Math.min(hour, LEAST_OPEN) : hour;
  const opens = !spans.length || (fill !== undefined && heightOf(open, least) <= fill);
  const busy = opens ? open : folded;
  const hours = hoursOf(busy);
  const shared = fill === undefined ? hour : (fill - gap * (busy.length - 1)) / hours;
  const scale = Math.min(Math.max(shared, opens ? least : hour), Math.max(most, hour));
  const within = ({ from, to }: Stretch) => spans.filter(({ start }) => start >= from && start < to);
  const placed: (Stretch & { top: number })[] = [];
  const gaps: AxisGap[] = [];
  let top = 0;
  busy.forEach((one, i) => {
    const before = busy[i - 1];
    if (before) {
      // Free by the items' own minutes; beside the day's hours without any, by those.
      const ends = within(before).map((span) => span.end);
      const starts = within(one).map((span) => span.start);
      gaps.push({
        from: ends.length ? Math.max(...ends) : before.to,
        to: starts.length ? Math.min(...starts) : one.from,
        top,
        height: gap,
      });
      top += gap;
    }
    placed.push({ ...one, top });
    top += ((one.to - one.from) / HOUR) * scale;
  });
  const height = top;
  const y = (minute: number): number => {
    let previous: (typeof placed)[number] | undefined;
    for (const one of placed) {
      if (minute < one.from) {
        if (!previous) return 0;
        const end = one.top - gap;
        return end + ((minute - previous.to) / (one.from - previous.to)) * gap;
      }
      if (minute <= one.to) return one.top + ((minute - one.from) / HOUR) * scale;
      previous = one;
    }
    return height;
  };
  return {
    height,
    y,
    shows: (minute) => minute >= (busy[0]?.from ?? 0) && minute <= (busy[busy.length - 1]?.to ?? 0),
    perMinute: scale / HOUR,
    hours: placed.flatMap((one) =>
      Array.from({ length: (one.to - one.from) / HOUR + 1 }, (_, i) => {
        const minute = one.from + i * HOUR;
        return { minute, y: y(minute) };
      }),
    ),
    gaps,
  };
}
