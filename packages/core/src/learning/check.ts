/**
 * "Abfragen": learnt cards (`stage.ts`) leave the daily queue, and a check finds the ones that were forgotten. A round takes the
 * learnt cards in scope most likely forgotten first (lowest FSRS recall chance; ties in an order seeded per day, the same on
 * every device), skipping cards rated today, so a second check on the same day goes on where the first stopped. A check's
 * answers are ordinary ratings (Gewusst = Good, Vergessen = Again): a forgotten card lapses into its relearning steps and is no
 * longer learnt, so it is back in "Lernen" and its deck back in `learning` until it is learnt again.
 */
import { seededUnit } from "../hash";
import type { CardState } from "./cardState";
import { learningDay } from "./day";
import type { PlanCard, StudyScope } from "./dayPlan";
import type { CardId } from "./events";
import { recallChance } from "./recall";
import { isLearnt } from "./stage";

/** Cards in one round. */
export const CHECK_ROUND = 20;
/** A learnt card below this recall chance counts as shaky. */
export const SHAKY_RECALL = 0.9;

export interface CheckInput {
  /** Every card of the collection. */
  cards: readonly PlanCard[];
  scope: StudyScope;
  states: ReadonlyMap<CardId, CardState>;
  now: number;
  dayStartHour: number;
  weights?: readonly number[];
}

export interface CheckOverview {
  /** Learnt cards in scope (paused decks and suspended cards left out). */
  learnt: number;
  /** Of those, not rated today: what a check can still ask. */
  open: number;
  /** Of the open ones, those below `SHAKY_RECALL`. */
  shaky: number;
}

const inScope = (card: PlanCard, scope: StudyScope) =>
  scope.kind === "all" || (scope.kind === "limitKey" ? card.limitKey === scope.key : card.deckId === scope.deckId);

interface Candidate {
  id: CardId;
  recall: number;
  rank: number;
  open: boolean;
}

function candidates(input: CheckInput): Candidate[] {
  const day = learningDay(input.now, input.dayStartHour);
  const out: Candidate[] = [];
  for (const card of input.cards) {
    if (card.paused || !inScope(card, input.scope)) continue;
    const state = input.states.get(card.id);
    if (!state || state.suspended || !isLearnt(state)) continue;
    out.push({
      id: card.id,
      recall: recallChance(state, input.now, input.dayStartHour, input.weights) ?? 1,
      rank: seededUnit(`check:${card.id}:${day}`),
      open: learningDay(state.lastReviewAt, input.dayStartHour) !== day && state.buriedDay !== day,
    });
  }
  return out;
}

export function checkOverview(input: CheckInput): CheckOverview {
  const all = candidates(input);
  const open = all.filter((c) => c.open);
  return { learnt: all.length, open: open.length, shaky: open.filter((c) => c.recall < SHAKY_RECALL).length };
}

/** The cards of one round, the most likely forgotten first. */
export function checkRound(input: CheckInput, size = CHECK_ROUND): CardId[] {
  return candidates(input)
    .filter((c) => c.open)
    .sort((a, b) => a.recall - b.recall || a.rank - b.rank)
    .slice(0, size)
    .map((c) => c.id);
}
