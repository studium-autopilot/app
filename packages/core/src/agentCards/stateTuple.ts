/**
 * One card's stats as a tuple of numbers (measured 20–29 % smaller than objects). Order, each 0 when absent:
 *   0 phase (0 new, 1 learning, 2 review, 3 relearning)   1 step
 *   2 due (review: learning day; learning steps: instant)   3 interval days   4 stability   5 difficulty
 *   6 last rating's instant   7 reps   8 lapses   9 last rating (1–4)   10 Again count   11 day first learnt
 *   12 flags (1 suspended, 2 leech)   13 buried until learning day
 * Trailing zeros are cut, and a card with nothing but zeros (never touched) is the number 0. Learning day 0 is 1970-01-01, so 0
 * never stands for a real day.
 */
import { isLearningPhase, newCardState, type CardPhase, type CardState } from "../learning/cardState";
import type { Rating } from "../learning/fsrs";
import type { AgentCardStats } from "./types";

const PHASES: readonly CardPhase[] = ["new", "learning", "review", "relearning"];
const SUSPENDED = 1;
const LEECH = 2;
const FIELDS = 14;
const NEW = newCardState();

/** A card's ratings, gathered in one pass over the review log. */
export interface RatingSummary {
  last: Rating;
  /** Instant of `last`. */
  t: number;
  again: number;
}

export type StateTuple = number[] | 0;

export function encodeCard(state: CardState | undefined, ratings: RatingSummary | undefined): StateTuple {
  const s = state ?? NEW;
  const tuple = [
    PHASES.indexOf(s.phase),
    s.step,
    s.phase === "review" ? s.dueDay : isLearningPhase(s) ? s.dueAt : 0,
    s.intervalDays,
    s.stability,
    s.difficulty,
    s.lastReviewAt,
    s.reps,
    s.lapses,
    ratings?.last ?? 0,
    ratings?.again ?? 0,
    s.introducedDay ?? 0,
    (s.suspended ? SUSPENDED : 0) | (s.leech ? LEECH : 0),
    s.buriedDay ?? 0,
  ];
  let end = tuple.length;
  while (end > 0 && tuple[end - 1] === 0) end--;
  return end ? tuple.slice(0, end) : 0;
}

const orNull = (value: number) => (value === 0 ? null : value);

/**
 * The last learning day a tuple may hold, 9999-12-31 (the last day an `IsoDate` can name), and the last instant, that day's start
 * in UTC, so every date function the derivation calls returns a date instead of throwing. Real learning days (2000–2200 and
 * beyond) are far inside.
 */
export const MAX_DAY = 2_932_896;
const MAX_INSTANT = MAX_DAY * 86_400_000;
const COUNT = Number.MAX_SAFE_INTEGER;
const REAL = Number.MAX_VALUE;
/** Each field's largest value; every field is ≥ 0, and a whole number unless its limit is `REAL`. Due is checked by phase too. */
const LIMITS = [
  3,
  COUNT,
  MAX_INSTANT,
  COUNT,
  REAL,
  REAL,
  MAX_INSTANT,
  COUNT,
  COUNT,
  4,
  COUNT,
  MAX_DAY,
  SUSPENDED | LEECH,
  MAX_DAY,
];
const DUE = 2;

/** A tuple's stats, or the tuple's position of the first bad field (null when the value isn't a tuple at all). */
export type DecodedCard = { ok: true; stats: AgentCardStats } | { ok: false; field: number | null };

export function decodeCard(value: unknown): DecodedCard {
  if (value !== 0 && !(Array.isArray(value) && value.length > 0 && value.length <= FIELDS))
    return { ok: false, field: null };
  const tuple: unknown[] = value === 0 ? [] : value;
  const f: number[] = [];
  for (let i = 0; i < FIELDS; i++) {
    const field = i < tuple.length ? tuple[i] : 0;
    const limit = LIMITS[i]!;
    if (typeof field !== "number" || !(field >= 0 && field <= limit) || (limit !== REAL && !Number.isInteger(field)))
      return { ok: false, field: i };
    f.push(field);
  }
  const [
    phaseCode,
    step,
    due,
    intervalDays,
    stability,
    difficulty,
    lastReviewAt,
    reps,
    lapses,
    rating,
    again,
    introduced,
    flags,
    buried,
  ] = f as [
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  const phase = PHASES[phaseCode]!;
  // The scheduler gives every card past new a due: a review card's learning day, a step's instant.
  if (phase !== "new" && (due === 0 || (phase === "review" && due > MAX_DAY))) return { ok: false, field: DUE };
  const learning = phase === "learning" || phase === "relearning";
  const stats: AgentCardStats = {
    phase,
    step,
    dueDay: phase === "review" ? due : null,
    dueAt: learning ? due : null,
    intervalDays,
    stability,
    difficulty,
    lastReviewAt: orNull(lastReviewAt),
    reps,
    lapses,
    suspended: (flags & SUSPENDED) !== 0,
    leech: (flags & LEECH) !== 0,
    buriedDay: orNull(buried),
    introducedDay: orNull(introduced),
    lastRating: rating === 0 ? null : (rating as Rating),
    again,
  };
  return { ok: true, stats };
}
