/**
 * How long a new card stays in this student's memory, from their own answers: FSRS's first stability (its weights 0–3) by one
 * factor for the student and one per module, so the first repeats come when this student needs them, with nothing to set.
 *
 * Why only these weights: in simulated semesters even a student's true 21 weights foretold later answers no more than 2 % better
 * than the defaults, because a card comes at least weekly until it is learnt and FSRS corrects itself with every answer. What the
 * defaults get wrong is the first gap: a quick forgetter knew 78 % of the cards at their first repeat where an average student
 * knows 83 %, and 81 % with this fit; a strong one needed 5 to 11 % fewer answers (`memoryFit.test.ts` simulates both). The
 * factor starts at 1 and moves only as far as the answers carry it (a normal prior on its logarithm; a module's starts at the
 * student's), so a handful of answers changes next to nothing.
 *
 * It lies on top of the stored states, which stay as the log replays them on every app version and device. Nothing of it is stored
 * or synced: devices with the same log find the same fit. Today's answers count from tomorrow, so no other card's date moves
 * during a session.
 */
import type { CardState } from "./cardState";
import { learningDay, learningDayStart } from "./day";
import type { CardId } from "./events";
import { FSRS6_DEFAULT_WEIGHTS, forgettingCurve, nextMemoryState, type MemoryState, type Rating } from "./fsrs";
import type { SchedulingOptions } from "./options";
import type { ReviewEntry } from "./replay";

export interface MemoryFit {
  /** Logarithm of the student's factor. */
  student: number;
  /** The same per module (`limitKey`) with answers of its own. */
  modules: ReadonlyMap<string, number>;
  /** Answers it rests on: a card's first repeats on later days. */
  answers: number;
}

export const NO_FIT: MemoryFit = Object.freeze({ student: 0, modules: new Map<string, number>(), answers: 0 });

/** Spread of the factor's logarithm among students, and among one student's modules. */
const STUDENT_SPREAD = 0.7;
const MODULE_SPREAD = 0.4;
/** The logarithm is looked for up to this far either way, first in wide steps, then in narrow ones around the best. */
const FURTHEST = 1.5;
const WIDE = 0.25;
const NARROW = 0.125;
/** The first stability shows in a card's first repeats; later ones say more about the answers in between. */
const REPEATS = 2;
/** The newest cards it looks at: enough for a sure answer, few enough for a phone. */
const MOST_CARDS = 400;

const weightsAt = (log: number): readonly number[] =>
  log === 0 ? FSRS6_DEFAULT_WEIGHTS : FSRS6_DEFAULT_WEIGHTS.map((w, i) => (i < 4 ? w * Math.exp(log) : w));

/** The FSRS weights a module's cards go by; without a module of its own, the student's. */
export const fittedWeights = (fit: MemoryFit, module: string | null): readonly number[] =>
  weightsAt((module === null ? undefined : fit.modules.get(module)) ?? fit.student);

/** The hour the student's day began when a rating was given (`optionsAt`). */
export type HourAt = (t: number) => number;

/** The days between two ratings as the scheduler counted them (`elapsedDays`): both by the day's start at the later one. */
function daysBetween(last: ReviewEntry, review: ReviewEntry, hourAt: HourAt): number {
  const hour = hourAt(review.t);
  return Math.max(0, review.day - (hour === hourAt(last.t) ? last.day : learningDay(last.t, hour)));
}

/** A card's memory after its ratings, in order; a rating of a new card (also after a reset) starts it afresh. */
export function memoryOf(
  reviews: readonly ReviewEntry[],
  weights: readonly number[],
  hourAt: HourAt,
): MemoryState | null {
  let memory: MemoryState | null = null;
  let last: ReviewEntry | null = null;
  for (const review of reviews) {
    if (review.phaseBefore === "new") memory = null;
    memory = nextMemoryState(weights, memory, memory && last ? daysBetween(last, review, hourAt) : 0, review.rating);
    last = review;
  }
  return memory;
}

/** A card's first ratings, each with the days since the one before. */
interface Beginning {
  t: number;
  answers: { elapsed: number; rating: Rating }[];
}

/** A card's ratings from its last start up to its `REPEATS`th repeat on a later day; null without such a repeat. */
function beginning(reviews: readonly ReviewEntry[], hourAt: HourAt): Beginning | null {
  let out: Beginning | null = null;
  let last: ReviewEntry | null = null;
  let repeats = 0;
  for (const review of reviews) {
    if (review.phaseBefore === "new") {
      out = { t: review.t, answers: [] };
      last = null;
      repeats = 0;
    }
    if (!out || repeats === REPEATS) continue;
    const elapsed = last ? daysBetween(last, review, hourAt) : 0;
    if (elapsed) repeats++;
    out.answers.push({ elapsed, rating: review.rating });
    last = review;
  }
  return repeats ? out : null;
}

/** How badly the factor explains the answers: their negative log-likelihood and the distance from `centre`. */
function misfit(cards: readonly Beginning[], log: number, centre: number, spread: number): number {
  const weights = weightsAt(log);
  let cost = (log - centre) ** 2 / (2 * spread ** 2);
  for (const card of cards) {
    let memory: MemoryState | null = null;
    for (const { elapsed, rating } of card.answers) {
      if (memory && elapsed > 0) {
        const recall = Math.min(0.999, Math.max(0.001, forgettingCurve(weights, elapsed, memory.stability)));
        cost -= Math.log(rating > 1 ? recall : 1 - recall);
      }
      memory = nextMemoryState(weights, memory, elapsed, rating);
    }
  }
  return cost;
}

function likeliest(cards: readonly Beginning[], centre: number, spread: number): number {
  let best = 0;
  let least = misfit(cards, 0, centre, spread);
  const look = (log: number) => {
    const cost = misfit(cards, log, centre, spread);
    if (cost < least) [best, least] = [log, cost];
  };
  for (let log = -FURTHEST; log <= FURTHEST; log += WIDE) if (log !== 0) look(log);
  const around = best;
  look(around - NARROW);
  look(around + NARROW);
  return best;
}

/** `reviews`: each card's in order. Those of `today` and later don't count yet. */
export function fitMemory(
  reviews: ReadonlyMap<CardId, readonly ReviewEntry[]>,
  moduleOf: (cardId: CardId) => string | undefined,
  today: number,
  hourAt: HourAt,
): MemoryFit {
  const cards: ({ id: CardId } & Beginning)[] = [];
  for (const [id, all] of reviews) {
    const start = beginning(
      all.filter((r) => r.day < today),
      hourAt,
    );
    if (start) cards.push({ id, ...start });
  }
  if (!cards.length) return NO_FIT;
  const newest = cards.sort((a, b) => b.t - a.t || (a.id < b.id ? -1 : 1)).slice(0, MOST_CARDS);
  const student = likeliest(newest, 0, STUDENT_SPREAD);
  const perModule = new Map<string, Beginning[]>();
  for (const card of newest) {
    const key = moduleOf(card.id);
    if (key === undefined) continue;
    const own = perModule.get(key);
    if (own) own.push(card);
    else perModule.set(key, [card]);
  }
  const modules = new Map<string, number>();
  for (const [key, own] of perModule) modules.set(key, likeliest(own, student, MODULE_SPREAD));
  const answers = newest.reduce((n, c) => n + c.answers.filter((a) => a.elapsed > 0).length, 0);
  return { student, modules, answers };
}

/**
 * A review card as this student remembers it: `memory`'s stability, the interval in proportion, at most `maximumInterval`. Other
 * states stay as they are.
 */
export function fittedState(
  state: CardState,
  memory: MemoryState | null,
  { dayStartHour, maximumInterval }: Pick<SchedulingOptions, "dayStartHour" | "maximumInterval">,
): CardState {
  if (state.phase !== "review" || !memory || !(state.stability > 0) || memory.stability === state.stability)
    return state;
  const scaled = Math.round((state.intervalDays * memory.stability) / state.stability);
  const intervalDays = Math.max(1, Math.min(scaled, maximumInterval));
  const dueDay = state.dueDay - state.intervalDays + intervalDays;
  return { ...state, ...memory, intervalDays, dueDay, dueAt: learningDayStart(dueDay, dayStartHour) };
}
