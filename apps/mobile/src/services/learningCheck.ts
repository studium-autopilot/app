/**
 * "Abfragen" as a session engine: one round of learnt cards from core's `checkRound` (the most likely forgotten first), each
 * answered Gewusst or Vergessen and written to the log as an ordinary rating (Good or Again), so sync, undo and replay treat it
 * like any other. A forgotten card lapses into its relearning steps and so is back in Lernen; the round only counts it.
 */
import {
  checkRound,
  currentOptions,
  isLearnt,
  learningDay,
  type CardId,
  type StudyScope,
} from "@studium-autopilot/core";
import type { LearningScope } from "../state/learning";
import { rateCard, undoRating } from "./learningLog";
import type { Engine } from "./learningSession";
import type { CardIndex } from "./learningView";
import type { Runtime } from "./runtime";

/** One deck before a module before everything. */
export function studyScopeOf(scope: LearningScope): StudyScope {
  if (scope.deckId) return { kind: "deck", deckId: scope.deckId };
  if (scope.limitKey) return { kind: "limitKey", key: scope.limitKey };
  return { kind: "all" };
}

export function checkEngine(rt: Runtime, index: CardIndex, scope: LearningScope): Engine {
  const options = () => currentOptions(rt.learning.options);
  let queue: CardId[] = checkRound({
    cards: index.cards,
    scope: studyScopeOf(scope),
    states: rt.learning.states,
    now: rt.deps.clock.now(),
    dayStartHour: options().dayStartHour,
    weights: options().weights,
  });
  const answers: { cardId: CardId; eventId: string; forgotten: boolean }[] = [];
  return {
    mode: "check",
    next: () => (queue[0] === undefined ? null : { cardId: queue[0], queue: "due" }),
    async answer({ cardId }, rating, durationMs) {
      const forgotten = rating === 1;
      const rated = await rateCard(rt, cardId, forgotten ? 1 : 3, durationMs);
      queue = queue.filter((id) => id !== cardId);
      answers.push({ cardId, eventId: rated.eventId, forgotten });
    },
    async undo() {
      const last = answers.pop();
      if (!last) return;
      await undoRating(rt, last.eventId, last.cardId);
      queue = [last.cardId, ...queue];
    },
    counts: () => ({ done: answers.length, remaining: queue.length, canUndo: answers.length > 0 }),
    refresh(cards) {
      // A card edited away, suspended, buried or rated on another device meanwhile leaves the round.
      const { dayStartHour } = options();
      const today = learningDay(rt.deps.clock.now(), dayStartHour);
      queue = queue.filter((id) => {
        const state = rt.learning.states.get(id);
        return (
          cards.card.has(id) &&
          !!state &&
          isLearnt(state) &&
          !state.suspended &&
          state.buriedDay !== today &&
          learningDay(state.lastReviewAt, dayStartHour) !== today
        );
      });
    },
    waiting: () => null,
    goal: () => null,
    checkpoint: () => false,
    keepGoing: () => undefined,
    forgotten: () => answers.filter((a) => a.forgotten).length,
  };
}
