/**
 * A day's time axis that spends its height where something happens. Hours with an item stand at one scale, so a block's length
 * is its duration and two that overlap stand side by side; a longer stretch without any folds to a fixed height that says how
 * much time is free. A day from 08:00 to 21:15 fits a phone's screen that way, where an even axis scrolled past three empty hours.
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
  /** Points per minute, outside the folds. */
  perMinute: number;
  hours: readonly { minute: number; y: number }[];
  gaps: readonly AxisGap[];
}

export interface AxisSizes {
  /** Points per hour; with `fill` the least. */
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

interface Cluster {
  /** Whole hours round the items. */
  from: number;
  to: number;
  firstStart: number;
  lastEnd: number;
}

function clusters(spans: readonly AxisSpan[]): Cluster[] {
  const out: Cluster[] = [];
  for (const { start, end } of [...spans].sort((a, b) => a.start - b.start || a.end - b.end)) {
    const from = Math.floor(start / HOUR) * HOUR;
    const to = Math.max(from + HOUR, Math.ceil(end / HOUR) * HOUR);
    const last = out[out.length - 1];
    if (last && from - last.to < FOLDS_FROM) {
      last.to = Math.max(last.to, to);
      last.lastEnd = Math.max(last.lastEnd, end);
    } else out.push({ from, to, firstStart: start, lastEnd: end });
  }
  return out;
}

/** The axis of a day or, with every day's spans, of a week; null without any. */
export function elasticAxis(
  spans: readonly AxisSpan[],
  { hour, fill, most = hour, gap = GAP }: AxisSizes,
): ElasticAxis | null {
  const busy = clusters(spans);
  if (!busy.length) return null;
  const hours = busy.reduce((sum, one) => sum + (one.to - one.from) / HOUR, 0);
  const shared = fill === undefined ? hour : (fill - gap * (busy.length - 1)) / hours;
  const scale = Math.min(Math.max(shared, hour), Math.max(most, hour));
  const placed: (Cluster & { top: number })[] = [];
  const gaps: AxisGap[] = [];
  let top = 0;
  busy.forEach((one, i) => {
    const before = busy[i - 1];
    if (before) {
      gaps.push({ from: before.lastEnd, to: one.firstStart, top, height: gap });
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
