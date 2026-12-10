/**
 * Interval fuzz as in Anki and ts-fsrs: from 2.5 days on, an interval is spread over a range (±1 day plus 15 % up to 7 days, 10 %
 * up to 20 days, 5 % beyond) so cards learnt together don't stay due together. The factor comes from `seededUnit`, so every
 * device computes the same interval from the same history. An interval that is longer than the time since the last review is
 * never fuzzed down to that time or below (floor at elapsed + 1), so a late review can't shorten the gap.
 */

const RANGES: readonly { from: number; to: number; share: number }[] = [
  { from: 2.5, to: 7, share: 0.15 },
  { from: 7, to: 20, share: 0.1 },
  { from: 20, to: Infinity, share: 0.05 },
];

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

/** The range fuzz may pick from; identical to ts-fsrs `getFuzzRange`. */
export function fuzzRange(interval: number, elapsedDays: number, maximum: number): { min: number; max: number } {
  let delta = 1;
  for (const range of RANGES) delta += range.share * Math.max(Math.min(interval, range.to) - range.from, 0);
  const capped = Math.min(interval, maximum);
  let min = Math.max(2, Math.round(capped - delta));
  const max = Math.min(Math.round(capped + delta), maximum);
  if (capped > elapsedDays) min = Math.max(min, elapsedDays + 1);
  return { min: Math.min(min, max), max };
}

/**
 * Whole days for an unrounded interval, at least `minimum` (keeps Hard < Good < Easy) and at most `maximum`. `factor` in [0, 1)
 * picks a day within the fuzz range; null turns fuzz off.
 */
export function fuzzedInterval(
  interval: number,
  minimum: number,
  maximum: number,
  elapsedDays: number,
  factor: number | null,
): number {
  const low = Math.min(minimum, maximum);
  const value = clamp(interval, low, maximum);
  if (factor === null || value < 2.5) return clamp(Math.round(value), low, maximum);
  const range = fuzzRange(value, elapsedDays, maximum);
  const from = clamp(range.min, low, maximum);
  const to = clamp(range.max, from, maximum);
  return Math.min(to, Math.floor(from + factor * (to - from + 1)));
}
