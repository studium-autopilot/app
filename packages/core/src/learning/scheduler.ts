/**
 * What a rating does to a card, as in Anki with FSRS-6: new cards go through the learning steps, review cards that are
 * forgotten go through the relearning steps, intervals keep Hard < Good < Easy and are fuzzed reproducibly (seed: card id and
 * number of reviews). Same-day reviews use FSRS's short-term stability. Steps of a day or longer are due at the start of that
 * learning day.
 */
import { seededUnit } from "../hash";
import { isLearningPhase, newCardState, type CardState } from "./cardState";
import { learningDay, learningDayStart, MS_PER_MINUTE } from "./day";
import { intervalForRetention, nextMemoryState, type MemoryState, type Rating } from "./fsrs";
import { fuzzedInterval } from "./fuzz";
import type { SchedulingOptions } from "./options";

export interface RatingContext {
  cardId: string;
  options: SchedulingOptions;
  /** Instant of the rating. */
  now: number;
}

/** The four possible next states, index 0 = Again … 3 = Easy; the app labels the buttons with them. */
export type RatingPreview = readonly [CardState, CardState, CardState, CardState];

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

/** Whole learning days since the last rating (0 on the same day or for a new card). */
export function elapsedDays(card: CardState, now: number, dayStartHour: number): number {
  if (!card.lastReviewAt) return 0;
  return Math.max(0, learningDay(now, dayStartHour) - learningDay(card.lastReviewAt, dayStartHour));
}

/** Leech marking as in Anki: at the threshold, then every half threshold more. */
function becomesLeech(lapses: number, threshold: number): boolean {
  if (!(threshold > 0) || lapses < threshold) return false;
  return (lapses - threshold) % Math.max(1, Math.ceil(threshold / 2)) === 0;
}

export function previewRatings(card: CardState, ctx: RatingContext): RatingPreview {
  const outcome = outcomes(card, ctx);
  return [outcome(1), outcome(2), outcome(3), outcome(4)];
}

export function rateCard(card: CardState, rating: Rating, ctx: RatingContext): CardState {
  return outcomes(card, ctx)(rating);
}

/** The next state per rating, computed on demand: a replay builds one state per rating, the buttons all four. */
function outcomes(card: CardState, ctx: RatingContext): (rating: Rating) => CardState {
  const { options: o, now } = ctx;
  const hour = o.dayStartHour;
  const today = learningDay(now, hour);
  const elapsed = elapsedDays(card, now, hour);
  const fresh = card.phase === "new" || !(card.stability > 0);
  const previous: MemoryState | null = fresh ? null : { difficulty: card.difficulty, stability: card.stability };
  const memory: (MemoryState | undefined)[] = [];
  const mem = (rating: Rating) => (memory[rating] ??= nextMemoryState(o.weights, previous, elapsed, rating));
  const factor = o.fuzz ? seededUnit(`${ctx.cardId}:${card.reps}`) : null;
  const interval = (rating: Rating, minimum: number) =>
    fuzzedInterval(
      intervalForRetention(o.weights, mem(rating).stability, o.desiredRetention),
      minimum,
      o.maximumInterval,
      elapsed,
      factor,
    );

  const base = (rating: Rating): CardState => ({
    ...card,
    ...mem(rating),
    lastReviewAt: now,
    reps: card.reps + 1,
    buriedDay: card.buriedDay === today ? card.buriedDay : null,
    introducedDay: card.phase === "new" ? today : card.introducedDay,
  });
  const step = (rating: Rating, phase: "learning" | "relearning", index: number, minutes: number): CardState => {
    const dueAt =
      minutes >= 1440
        ? learningDayStart(today + Math.round(minutes / 1440), hour)
        : now + Math.round(minutes * MS_PER_MINUTE);
    return { ...base(rating), phase, step: index, dueAt, dueDay: 0 };
  };
  const review = (rating: Rating, days: number): CardState => ({
    ...base(rating),
    phase: "review",
    step: 0,
    intervalDays: days,
    dueDay: today + days,
    dueAt: learningDayStart(today + days, hour),
  });

  if (card.phase === "review") {
    const hard = () => interval(2, 1);
    const good = () => interval(3, hard() + 1);
    return (rating) => {
      if (rating === 2) return review(2, hard());
      if (rating === 3) return review(3, good());
      if (rating === 4) return review(4, interval(4, good() + 1));
      const lapses = card.lapses + 1;
      const first = o.relearningSteps[0];
      const lapsed =
        first !== undefined
          ? { ...step(1, "relearning", 0, first), intervalDays: interval(1, 1) }
          : review(1, interval(1, 1));
      return { ...lapsed, lapses, leech: card.leech || becomesLeech(lapses, o.leechThreshold) };
    };
  }

  const relearning = card.phase === "relearning";
  const steps = relearning ? o.relearningSteps : o.learningSteps;
  const phase = relearning ? "relearning" : "learning";
  const index = isLearningPhase(card) ? clamp(card.step, 0, Math.max(0, steps.length - 1)) : 0;
  const good = () => interval(3, 1);
  return (rating) => {
    if (rating === 1) {
      const first = steps[0];
      return first !== undefined ? step(1, phase, 0, first) : review(1, interval(1, 1));
    }
    if (rating === 2) {
      const minutes = hardDelayMinutes(steps, index);
      return minutes !== null ? step(2, phase, index, minutes) : review(2, Math.min(interval(2, 1), good()));
    }
    if (rating === 3) {
      const next = steps[index + 1];
      return next !== undefined ? step(3, phase, index + 1, next) : review(3, good());
    }
    return review(4, interval(4, good() + 1));
  };
}

/**
 * Delay for Hard in step `index`: in the first step the mean of the first two steps (with only one step 1.5 times it, at most a
 * day longer); in later steps the current step again.
 */
export function hardDelayMinutes(steps: readonly number[], index: number): number | null {
  const current = steps[index];
  const first = steps[0];
  if (current === undefined || first === undefined) return null;
  if (index > 0) return current;
  const second = steps[1];
  return second !== undefined ? (first + second) / 2 : Math.min(first * 1.5, first + 1440);
}

/** Non-rating actions on one card. */
/** `unsuspend` brings a card back to normal: not suspended and no longer marked as a leech, as in the plugin. */
export type CardAction = "suspend" | "unsuspend" | "reset" | "bury";

export function applyCardAction(card: CardState, action: CardAction, now: number, dayStartHour: number): CardState {
  switch (action) {
    case "suspend":
      return { ...card, suspended: true };
    case "unsuspend":
      return { ...card, suspended: false, leech: false };
    case "reset":
      return newCardState();
    case "bury":
      return { ...card, buriedDay: learningDay(now, dayStartHour) };
  }
}
