/**
 * What is due today, with Anki's daily limits per module plus limits across all modules. Today's counts come from the whole
 * collection, never only from the cards in scope: a module that has had its 20 new cards today offers none in any of its
 * sub-decks. Learning steps have no limit. New cards come in deck order (or a random order, the same on every device),
 * alternating between modules (first of each, then the second …); due cards come by due day, then in a per-day random order that
 * is the same on every device. Learnt cards are never due here (only a check asks them, `check.ts`), and a review card that isn't
 * learnt yet is due at most `LEARNING_GAP_DAYS` after its last rating (`reviewDay`, `stage.ts`). With `burySiblings`, at most one
 * card of a note comes per day. Before a module's exam (`exams`) as many new cards come as it takes to see them all in time, more
 * than the limits if need be (`examPrep.ts`); a limit of 0 stays 0. Paused decks, suspended and buried cards stay out. Leeches are only marked, never held back. The plan also says when the learning day ends, how many cards are
 * done today and the student's daily goal, which the session counts against.
 */
import { seededUnit } from "../hash";
import { isLearningPhase, type CardState } from "./cardState";
import type { DeckId, NoteId } from "./cards";
import { learningDay, learningDayStart } from "./day";
import type { CardId } from "./events";
import { MOST_NEW_A_DAY, newPerDay } from "./examPrep";
import type { DayPlanOptions } from "./options";
import type { ReviewEntry } from "./replay";
import { reviewDay } from "./stage";

/** Learning steps due within this time are shown now instead of waiting, as in Anki. */
export const LEARN_AHEAD_MS = 20 * 60_000;

export interface PlanCard {
  id: CardId;
  noteId: NoteId;
  deckId: DeckId;
  /** `limitKey(deck)`: the module, or the deck itself. */
  limitKey: string;
  /** Order within the collection (deck order, then note order). */
  position: number;
  /** The deck is paused. */
  paused: boolean;
}

export type StudyScope = { kind: "all" } | { kind: "limitKey"; key: string } | { kind: "deck"; deckId: DeckId };

/**
 * "More new cards today", for the current learning day: the cards asked for per limit key, and in total the same cards plus what
 * exams took past the total limit when they were asked for (`moreNew`).
 */
export interface ExtraNew {
  perKey: Readonly<Record<string, number>>;
  total: number;
}

export const NO_EXTRA: ExtraNew = Object.freeze({ perKey: Object.freeze({}), total: 0 });

export interface DayPlanInput {
  /** Every card of the collection. */
  cards: readonly PlanCard[];
  scope: StudyScope;
  states: ReadonlyMap<CardId, CardState>;
  /** Ratings of the current learning day across the collection (older entries are ignored). */
  reviews: readonly ReviewEntry[];
  options: DayPlanOptions & { dayStartHour: number };
  now: number;
  extraNew?: ExtraNew;
  /** The learning day of the next exam per `limitKey`, where new cards are to keep up with it. */
  exams?: ReadonlyMap<string, number>;
}

export interface DayPlan {
  day: number;
  /** The instant this learning day ends: learning steps due later are tomorrow's. */
  ends: number;
  /** Cards of the collection rated today and not due again today (`doneToday`). */
  doneToday: number;
  /** Cards a day the student aims for (0: no goal). */
  goal: number;
  learningNow: CardId[];
  /** Learning cards due later today or on a later day, by due time. */
  learningLater: CardId[];
  due: CardId[];
  new: CardId[];
  /** New cards held back only by a limit (siblings count once), in the order they would come. */
  heldBack: { id: CardId; limitKey: string }[];
  /** Due cards held back by a review limit. */
  dueHeldBack: number;
  /** New cards a day it takes until the exam per `limitKey` (`newPerDay`), today's included; without an upper bound. */
  pace: ReadonlyMap<string, number>;
  /** How many of `new`, its first ones, come because an exam needs them today. */
  forExams: number;
  /** New cards of today, done and planned, past the total limit because exams need them: `moreNew` adds to these. */
  overTotal: number;
}

const inScope = (card: PlanCard, scope: StudyScope) =>
  scope.kind === "all" || (scope.kind === "limitKey" ? card.limitKey === scope.key : card.deckId === scope.deckId);

const bump = (map: Map<string, number>, key: string) => map.set(key, (map.get(key) ?? 0) + 1);

export function dayPlan(input: DayPlanInput): DayPlan {
  const { options: o, now, states } = input;
  const extra = input.extraNew ?? NO_EXTRA;
  const day = learningDay(now, o.dayStartHour);
  const ends = learningDayStart(day + 1, o.dayStartHour);
  const byId = new Map(input.cards.map((c) => [c.id, c]));

  const newToday = new Map<string, number>();
  const reviewsToday = new Map<string, number>();
  const seenNotes = new Set<NoteId>();
  let newAll = 0;
  let reviewsAll = 0;
  for (const entry of input.reviews) {
    if (entry.day !== day) continue;
    const card = byId.get(entry.cardId);
    if (entry.phaseBefore === "new") newAll++;
    if (entry.phaseBefore === "review") reviewsAll++;
    if (!card) continue;
    if (entry.phaseBefore === "new") bump(newToday, card.limitKey);
    if (entry.phaseBefore === "review") bump(reviewsToday, card.limitKey);
    seenNotes.add(card.noteId);
  }

  const learning: { id: CardId; dueAt: number }[] = [];
  const due: { id: CardId; dueDay: number; rank: number }[] = [];
  const fresh: PlanCard[] = [];
  for (const card of input.cards) {
    if (!inScope(card, input.scope) || card.paused) continue;
    const state = states.get(card.id);
    if (state && (state.suspended || state.buriedDay === day)) continue;
    if (!state || state.phase === "new") fresh.push(card);
    else if (isLearningPhase(state)) learning.push({ id: card.id, dueAt: state.dueAt });
    else {
      const at = reviewDay(state);
      if (at !== null && at <= day) due.push({ id: card.id, dueDay: at, rank: seededUnit(`${card.id}:${day}`) });
    }
  }
  learning.sort((a, b) => a.dueAt - b.dueAt);
  due.sort((a, b) => a.dueDay - b.dueDay || a.rank - b.rank);

  const taken = new Set<NoteId>();
  const free = (card: PlanCard) => !o.burySiblings || (!seenNotes.has(card.noteId) && !taken.has(card.noteId));
  const plan: DayPlan = {
    day,
    ends,
    doneToday: doneToday(input.reviews, states, day, ends),
    goal: o.dailyGoal,
    learningNow: learning.filter((c) => c.dueAt <= now + LEARN_AHEAD_MS).map((c) => c.id),
    learningLater: learning.filter((c) => c.dueAt > now + LEARN_AHEAD_MS).map((c) => c.id),
    due: [],
    new: [],
    heldBack: [],
    dueHeldBack: 0,
    pace: paceOf(input, day, newToday),
    forExams: 0,
    overTotal: 0,
  };

  let reviewsLeft = Math.max(0, o.reviewsTotal - reviewsAll);
  const reviewsLeftFor = new Map<string, number>();
  for (const { id } of due) {
    const card = byId.get(id) as PlanCard;
    const left =
      reviewsLeftFor.get(card.limitKey) ?? Math.max(0, o.reviewsPerModule - (reviewsToday.get(card.limitKey) ?? 0));
    if (!free(card)) continue;
    if (left <= 0 || reviewsLeft <= 0) {
      plan.dueHeldBack++;
      continue;
    }
    reviewsLeftFor.set(card.limitKey, left - 1);
    reviewsLeft--;
    taken.add(card.noteId);
    plan.due.push(id);
  }

  // What an exam still needs today comes whatever the total limit has left, and before the rest; the limits hold for that.
  const wanted = o.newTotal > 0 && o.newPerModule > 0;
  const needed = (key: string) => (wanted ? Math.min(MOST_NEW_A_DAY, plan.pace.get(key) ?? 0) : 0);
  const leftFor = new Map<string, number>();
  const left = (key: string) =>
    leftFor.get(key) ??
    Math.max(0, Math.max(o.newPerModule, needed(key)) + (extra.perKey[key] ?? 0) - (newToday.get(key) ?? 0));
  let totalLeft = o.newTotal + extraHere(input, extra) - newAll;
  const take = (card: PlanCard) => {
    taken.add(card.noteId);
    leftFor.set(card.limitKey, left(card.limitKey) - 1);
    totalLeft--;
    plan.new.push(card.id);
  };
  const order = interleave(fresh, o.newOrder === "random");
  const first = new Set<CardId>();
  const firstFor = new Map<string, number>();
  for (const card of order) {
    const key = card.limitKey;
    const open = needed(key) - (newToday.get(key) ?? 0) - (firstFor.get(key) ?? 0);
    // Counted once it may come: a sibling that has to wait takes no place from the module's other cards.
    if (open <= 0 || !free(card)) continue;
    bump(firstFor, key);
    first.add(card.id);
    take(card);
  }
  plan.forExams = first.size;
  for (const card of order) {
    if (first.has(card.id) || !free(card)) continue;
    if (left(card.limitKey) > 0 && totalLeft > 0) take(card);
    else {
      taken.add(card.noteId);
      plan.heldBack.push({ id: card.id, limitKey: card.limitKey });
    }
  }
  plan.overTotal = Math.max(0, -totalLeft);
  return plan;
}

/**
 * The extra new cards in total, as far as they count in this scope. What makes up for exams (`ExtraNew`) counts here only once those
 * cards are learnt: the ones still to come in other modules take nothing from this scope, so making up for them would give it more
 * than the student asked for.
 */
function extraHere(input: DayPlanInput, extra: ExtraNew): number {
  const asked = Object.values(extra.perKey).reduce((sum, n) => sum + n, 0);
  const forExams = extra.total - asked;
  if (forExams <= 0 || input.scope.kind === "all") return extra.total;
  const whole = dayPlan({ ...input, scope: { kind: "all" } });
  const here = new Set(input.cards.filter((card) => inScope(card, input.scope)).map((card) => card.id));
  const elsewhere = whole.new.slice(0, whole.forExams).filter((id) => !here.has(id)).length;
  return asked + Math.max(0, forExams - elsewhere);
}

/** The new cards of the whole collection, by module, over the days to its exam; what came today counts as not seen yet. */
function paceOf(input: DayPlanInput, day: number, newToday: ReadonlyMap<string, number>): Map<string, number> {
  const pace = new Map<string, number>();
  if (!input.exams?.size) return pace;
  const left = new Map<string, number>();
  for (const card of input.cards) {
    const state = input.states.get(card.id);
    if (!card.paused && !state?.suspended && (!state || state.phase === "new")) bump(left, card.limitKey);
  }
  for (const [key, exam] of input.exams) {
    const perDay = newPerDay((left.get(key) ?? 0) + (newToday.get(key) ?? 0), exam - day);
    if (left.get(key) && perDay) pace.set(key, perDay);
  }
  return pace;
}

/** A card that comes back today: in a learning step due before the day ends, not suspended or buried. */
export function openToday(state: CardState | undefined, day: number, ends: number): boolean {
  return !!state && isLearningPhase(state) && !state.suspended && state.buriedDay !== day && state.dueAt < ends;
}

/**
 * Cards done today: rated on this learning day and not coming back today. A card in its learning steps counts once it leaves
 * them, so the count only grows as cards are finished, and every device that has the same log counts the same.
 */
export function doneToday(
  reviews: readonly ReviewEntry[],
  states: ReadonlyMap<CardId, CardState>,
  day: number,
  ends: number,
): number {
  const rated = new Set<CardId>();
  for (const entry of reviews) if (entry.day === day) rated.add(entry.cardId);
  let done = 0;
  for (const id of rated) if (!openToday(states.get(id), day, ends)) done++;
  return done;
}

/** New cards in deck order (or by a rank seeded with the card id), alternating between limit keys. */
function interleave(cards: readonly PlanCard[], random: boolean): PlanCard[] {
  const order = random
    ? (a: PlanCard, b: PlanCard) => seededUnit(`new:${a.id}`) - seededUnit(`new:${b.id}`)
    : (a: PlanCard, b: PlanCard) => a.position - b.position;
  const groups = new Map<string, PlanCard[]>();
  for (const card of [...cards].sort(order)) {
    const group = groups.get(card.limitKey);
    if (group) group.push(card);
    else groups.set(card.limitKey, [card]);
  }
  const lists = [...groups.values()];
  const out: PlanCard[] = [];
  for (let i = 0; out.length < cards.length; i++)
    for (const list of lists) if (i < list.length) out.push(list[i] as PlanCard);
  return out;
}

export const MORE_NEW_DEFAULT = 10;

/**
 * "N more new cards today": frees exactly the next `count` held-back cards (Infinity frees all), as many per module as come
 * from there and as many in total, added to what is already extra today and to what exams take past the limit. `whole` is the
 * plan of the whole collection where `plan` is one deck's: the exams of the other modules come first there, and would use up the
 * cards the student asked for.
 */
export function moreNew(
  plan: DayPlan,
  extra: ExtraNew = NO_EXTRA,
  count = MORE_NEW_DEFAULT,
  whole: Pick<DayPlan, "overTotal"> = plan,
): { extra: ExtraNew; freed: number } {
  const next = plan.heldBack.slice(0, count);
  const perKey: Record<string, number> = { ...extra.perKey };
  for (const card of next) perKey[card.limitKey] = (perKey[card.limitKey] ?? 0) + 1;
  return {
    extra: { perKey, total: extra.total + (next.length ? whole.overTotal + next.length : 0) },
    freed: next.length,
  };
}
