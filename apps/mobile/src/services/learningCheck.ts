/**
 * "Abfragen" as a session engine: one round of learnt cards from core's `checkRound` (the most likely forgotten first), each
 * answered Gewusst or Vergessen and written to the log as an ordinary rating (Good or Again), so sync, undo and replay treat it
 * like any other. With more learnt cards open, the session offers another round (`more`). A forgotten card lapses into its
 * relearning steps and so is back in Lernen; the round only counts it.
 */
import {
  checkRound,
  currentOptions,
  isLearnt,
  learningDay,
  MAX_ANSWER_MS,
  type CardId,
  type StudyScope,
} from "@studium-autopilot/core";
import type { LearningScope } from "../state/learning";
import { rateCard, undoRating } from "./learningLog";
import type { Engine } from "./learningSession";
import type { CardFacts } from "./cardFacts";
import type { CardIndex } from "./learningView";
import type { Runtime } from "./runtime";

/** One deck before a module before everything. */
export function studyScopeOf(scope: LearningScope): StudyScope {
  if (scope.deckId) return { kind: "deck", deckId: scope.deckId };
  if (scope.limitKey) return { kind: "limitKey", key: scope.limitKey };
  return { kind: "all" };
}

export function checkEngine(rt: Runtime, facts: () => CardFacts, index: CardIndex, scope: LearningScope): Engine {
  const options = () => currentOptions(rt.learning.options);
  let cards = index;
  const nextRound = (): CardId[] =>
    checkRound({
      cards: cards.cards,
      scope: studyScopeOf(scope),
      states: facts().states,
      exams: facts().checkDays,
      now: rt.deps.clock.now(),
      dayStartHour: options().dayStartHour,
      desiredRetention: options().desiredRetention,
      weights: options().weights,
    });
  let queue = nextRound();
  /** `round`: the queue the answer was given in, which undoing it brings back (after "Noch 20 abfragen" another one is running). */
  let answers: readonly {
    cardId: CardId;
    eventId: string;
    forgotten: boolean;
    durationMs: number;
    round: readonly CardId[];
  }[] = [];
  /** Cards deleted, suspended, buried or rated on another device meanwhile leave the round. */
  const askable = (ids: readonly CardId[]): CardId[] => {
    const { dayStartHour } = options();
    const { states } = facts();
    const today = learningDay(rt.deps.clock.now(), dayStartHour);
    return ids.filter((id) => {
      const state = states.get(id);
      return (
        cards.card.has(id) &&
        !!state &&
        isLearnt(state) &&
        !state.suspended &&
        state.buriedDay !== today &&
        learningDay(state.lastReviewAt, dayStartHour) !== today
      );
    });
  };
  return {
    mode: "check",
    next: () => (queue[0] === undefined ? null : { cardId: queue[0], queue: "due" }),
    async answer({ cardId }, rating, durationMs) {
      const forgotten = rating === 1;
      const round = queue;
      const rated = await rateCard(rt, cardId, forgotten ? 1 : 3, durationMs);
      queue = queue.filter((id) => id !== cardId);
      answers = [
        ...answers,
        { cardId, eventId: rated.eventId, forgotten, durationMs: Math.min(durationMs, MAX_ANSWER_MS), round },
      ];
    },
    async undo() {
      const last = answers[answers.length - 1];
      if (!last) return;
      await undoRating(rt, last.eventId, last.cardId);
      answers = answers.slice(0, -1);
      queue = askable(last.round);
    },
    counts: () => ({ done: answers.length, remaining: queue.length, canUndo: answers.length > 0 }),
    refresh(changed) {
      cards = changed;
      queue = askable(queue);
    },
    waiting: () => null,
    goal: () => null,
    checkpoint: () => false,
    keepGoing: () => undefined,
    hold() {
      const held = { queue, answers };
      return () => ({ queue, answers } = held);
    },
    more() {
      const count = queue.length ? 0 : nextRound().length;
      return count ? { kind: "check", count } : null;
    },
    async goOn() {
      queue = nextRound();
    },
    summary: () => ({
      answers: answers.length,
      correct: answers.filter((a) => !a.forgotten).length,
      timeMs: answers.reduce((ms, a) => ms + a.durationMs, 0),
      learnt: 0,
    }),
    forgotten: () => answers.filter((a) => a.forgotten).length,
  };
}
