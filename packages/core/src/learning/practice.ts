/**
 * Practice: going through a fixed selection (before an exam, say) without changing any card's schedule; nothing is written to
 * the event log. "Again" puts the card back after four other cards, "knew it" finishes it.
 */
import { seededUnit } from "../hash";
import type { CardState } from "./cardState";
import type { DeckId } from "./cards";
import type { CardId } from "./events";
import type { ReviewEntry } from "./replay";

export const PRACTICE_AGAIN_AFTER = 4;

export interface PracticeCard {
  id: CardId;
  deckId: DeckId;
  limitKey: string;
  chapter: string | null;
}

export interface PracticeFilter {
  limitKey?: string;
  deckId?: DeckId;
  chapter?: string;
  /** all cards, cards ever rated Again, or leeches. */
  kind: "all" | "failed" | "leech";
}

/** Cards for practice in the given order; suspended cards stay out, cards of paused decks don't (practice goes on after an exam). */
export function practiceSelection(
  cards: readonly PracticeCard[],
  states: ReadonlyMap<CardId, CardState>,
  reviews: readonly ReviewEntry[],
  filter: PracticeFilter,
): CardId[] {
  const failed = filter.kind === "failed" ? new Set(reviews.filter((r) => r.rating === 1).map((r) => r.cardId)) : null;
  return cards
    .filter((card) => {
      const state = states.get(card.id);
      if (state?.suspended) return false;
      if (filter.limitKey !== undefined && card.limitKey !== filter.limitKey) return false;
      if (filter.deckId !== undefined && card.deckId !== filter.deckId) return false;
      if (filter.chapter !== undefined && card.chapter !== filter.chapter) return false;
      if (failed) return failed.has(card.id);
      if (filter.kind === "leech") return !!state?.leech;
      return true;
    })
    .map((card) => card.id);
}

interface PracticeStep {
  cardId: CardId;
  knew: boolean;
  from: number;
  /** Where "again" put it back, -1 when finished. */
  backAt: number;
  first: boolean;
}

export interface PracticeSession {
  queue: CardId[];
  total: number;
  finished: number;
  /** Cards known at their first showing. */
  correct: number;
  seen: CardId[];
  steps: PracticeStep[];
}

/** Shuffled with a seed, so the same seed gives the same order. */
export function startPractice(ids: readonly CardId[], seed: string): PracticeSession {
  const queue = [...ids].sort((a, b) => seededUnit(`${a}:${seed}`) - seededUnit(`${b}:${seed}`));
  return { queue, total: queue.length, finished: 0, correct: 0, seen: [], steps: [] };
}

export function answerPractice(p: PracticeSession, cardId: CardId, knew: boolean): PracticeSession {
  const from = p.queue.indexOf(cardId);
  if (from < 0) return p;
  const queue = p.queue.filter((_id, i) => i !== from);
  const first = !p.seen.includes(cardId);
  let backAt = -1;
  if (!knew) {
    backAt = Math.min(queue.length, PRACTICE_AGAIN_AFTER);
    queue.splice(backAt, 0, cardId);
  }
  return {
    ...p,
    queue,
    finished: p.finished + (knew ? 1 : 0),
    correct: p.correct + (first && knew ? 1 : 0),
    seen: first ? [...p.seen, cardId] : p.seen,
    steps: [...p.steps, { cardId, knew, from, backAt, first }],
  };
}

export function undoPractice(p: PracticeSession): PracticeSession | null {
  const step = p.steps[p.steps.length - 1];
  if (!step) return null;
  const queue = [...p.queue];
  if (step.backAt >= 0) queue.splice(step.backAt, 1);
  queue.splice(step.from, 0, step.cardId);
  return {
    ...p,
    queue,
    finished: p.finished - (step.knew ? 1 : 0),
    correct: p.correct - (step.first && step.knew ? 1 : 0),
    seen: step.first ? p.seen.filter((id) => id !== step.cardId) : p.seen,
    steps: p.steps.slice(0, -1),
  };
}
