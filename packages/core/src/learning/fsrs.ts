/**
 * FSRS-6 memory model: a card's difficulty and stability after a rating, and its forgetting curve. The formulas and the 21
 * default parameters follow ts-fsrs (MIT, github.com/open-spaced-repetition/ts-fsrs), re-implemented here; `fsrs.test.ts`
 * compares them bit for bit with ts-fsrs's FSRS-6 model, so switching libraries would not reschedule anyone silently.
 * Stability is in days (the interval after which recall drops to 90 %), difficulty runs from 1 to 10.
 */

/** 1 Again, 2 Hard, 3 Good, 4 Easy. */
export type Rating = 1 | 2 | 3 | 4;
export const RATINGS: readonly Rating[] = [1, 2, 3, 4];

export function isRating(value: unknown): value is Rating {
  return value === 1 || value === 2 || value === 3 || value === 4;
}

export const FSRS6_DEFAULT_WEIGHTS: readonly number[] = Object.freeze([
  0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722, 0.1666, 0.796, 1.4835, 0.0614, 0.2629, 1.6483, 0.6014,
  1.8729, 0.5425, 0.0912, 0.0658, 0.1542,
]);

export const STABILITY_MIN = 0.001;
export const STABILITY_MAX = 36500;

export interface MemoryState {
  difficulty: number;
  stability: number;
}

const round8 = (value: number) => Math.round(value * 1e8) / 1e8;
const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);
const at = (w: readonly number[], index: number) => w[index] ?? 0;

function decayFactor(w: readonly number[]): { decay: number; factor: number } {
  const decay = -at(w, 20);
  return { decay, factor: round8(Math.exp(Math.log(0.9) / decay) - 1) };
}

/** Probability of recalling a card `elapsedDays` after its last review. */
export function forgettingCurve(w: readonly number[], elapsedDays: number, stability: number): number {
  const { decay, factor } = decayFactor(w);
  return round8(Math.pow(1 + (factor * elapsedDays) / stability, decay));
}

/** Interval in days (unrounded) after which recall drops to `retention`; 0.9 gives the stability itself. */
export function intervalForRetention(w: readonly number[], stability: number, retention: number): number {
  const { decay, factor } = decayFactor(w);
  return (stability / factor) * (Math.pow(retention, 1 / decay) - 1);
}

function initialDifficulty(w: readonly number[], rating: Rating): number {
  return round8(at(w, 4) - Math.exp((rating - 1) * at(w, 5)) + 1);
}

function nextDifficulty(w: readonly number[], difficulty: number, rating: Rating): number {
  const delta = -at(w, 6) * (rating - 3);
  const damped = difficulty + round8((delta * (10 - difficulty)) / 9);
  return clamp(round8(at(w, 7) * initialDifficulty(w, 4) + (1 - at(w, 7)) * damped), 1, 10);
}

function recallStability(w: readonly number[], d: number, s: number, r: number, rating: Rating): number {
  const hard = rating === 2 ? at(w, 15) : 1;
  const easy = rating === 4 ? at(w, 16) : 1;
  const growth = Math.exp(at(w, 8)) * (11 - d) * Math.pow(s, -at(w, 9)) * (Math.exp((1 - r) * at(w, 10)) - 1) * hard * easy;
  return round8(clamp(s * (1 + growth), STABILITY_MIN, STABILITY_MAX));
}

function forgetStability(w: readonly number[], d: number, s: number, r: number): number {
  const value = at(w, 11) * Math.pow(d, -at(w, 12)) * (Math.pow(s + 1, at(w, 13)) - 1) * Math.exp((1 - r) * at(w, 14));
  return round8(clamp(value, STABILITY_MIN, STABILITY_MAX));
}

/** Same-day review (learning steps): short-term stability; Hard, Good and Easy never lower it. */
function shortTermStability(w: readonly number[], s: number, rating: Rating): number {
  const growth = Math.pow(s, -at(w, 19)) * Math.exp(at(w, 17) * (rating - 3 + at(w, 18)));
  return round8(clamp(s * (rating >= 2 ? Math.max(growth, 1) : growth), STABILITY_MIN, STABILITY_MAX));
}

/**
 * Memory state after a rating. `previous` null means the card has never been rated; `elapsedDays` counts whole learning days
 * since the last review (0 = same day, which uses the short-term formula).
 */
export function nextMemoryState(
  w: readonly number[],
  previous: MemoryState | null,
  elapsedDays: number,
  rating: Rating,
): MemoryState {
  if (!previous || !(previous.stability > 0)) {
    return {
      difficulty: clamp(initialDifficulty(w, rating), 1, 10),
      stability: clamp(at(w, rating - 1), STABILITY_MIN, STABILITY_MAX),
    };
  }
  const d = clamp(previous.difficulty, 1, 10);
  const s = Math.max(previous.stability, STABILITY_MIN);
  let stability: number;
  if (elapsedDays <= 0) stability = shortTermStability(w, s, rating);
  else {
    const r = forgettingCurve(w, elapsedDays, s);
    stability =
      rating === 1
        ? clamp(round8(s / Math.exp(at(w, 17) * at(w, 18))), STABILITY_MIN, forgetStability(w, d, s, r))
        : recallStability(w, d, s, r, rating);
  }
  return { difficulty: nextDifficulty(w, d, rating), stability };
}
