/**
 * `LearningSession` controllers for the full-screen sheet: a scheduled session on core's day plan and session functions
 * (`startSession`, `nextCard`, `answerCard`, `undoLastAnswer`), every rating written to the log; practice ("Üben"), which
 * goes through a selection without scheduling and writes nothing; or a check ("Abfragen", `learningCheck.ts`). Answers are queued, so a fast double tap can't interleave.
 * A rating always goes to the card on screen: the next card is chosen when the snapshot is built, never again at answer time,
 * when a learning step may have fallen due in the meantime. The card on screen can be suspended or buried; after that, after
 * the student edits a note, and after a sync brought another device's cards or ratings (the open sessions are in
 * `Runtime.learningSessions`), the session plans again (`refreshSession`) and keeps its counters. With steps longer than the
 * 20 minutes a step may come early, the session can run out while steps are still pending today: it says when they come back.
 * Progress counts cards (`sessionCounts`); when the session reaches the daily goal it shows no card until the student goes on
 * (`keepGoing`) or closes.
 */
import {
  answerCard,
  answerPractice,
  cardFace,
  currentOptions,
  doneTodayIn,
  goalCheckpoint,
  newCardState,
  nextCard,
  passGoal,
  practiceSelection,
  previewRatings,
  refreshSession,
  sessionCounts,
  startPractice,
  startSession,
  undoLastAnswer,
  undoPractice,
  type CardId,
  type PracticeFilter,
  type PracticeSession,
  type QueueKind,
  type StudySession,
} from "@studium-autopilot/core";
import type { LearningScope, LearningSession, LearningSessionSnapshot, SessionMode } from "../state/learning";
import { checkEngine, studyScopeOf } from "./learningCheck";
import { cardAction, rateCard, undoRating } from "./learningLog";
import { cardIndex, planFor, type CardIndex } from "./learningView";
import type { Runtime } from "./runtime";

export interface Shown {
  cardId: CardId;
  queue: QueueKind | null;
}

export interface Engine {
  /** The card to show next, as of now. */
  next(): Shown | null;
  answer(shown: Shown, rating: 1 | 2 | 3 | 4, durationMs: number): Promise<void>;
  undo(): Promise<void>;
  counts(): { done: number; remaining: number; canUndo: boolean };
  /** Plans again from the current cards (an edit, a suspended or buried card); `shown` is the card on screen. */
  refresh(index: CardIndex, shown: CardId | null): void;
  /** Nothing to show now: learning steps that come back later today, and when the first one does. */
  waiting(): { count: number; nextAt: number } | null;
  /** Cards done today and the daily goal; null without a goal (and in practice). */
  goal(): { today: number; goal: number } | null;
  /** The session just reached the goal and waits for `keepGoing`. */
  checkpoint(): boolean;
  keepGoing(): void;
  /** In a check, the cards answered Vergessen; 0 otherwise. */
  forgotten(): number;
  mode: SessionMode;
}

function scheduledEngine(rt: Runtime, index: CardIndex, scope: LearningScope): Engine {
  const now = () => rt.deps.clock.now();
  const studyScope = studyScopeOf(scope);
  const plan = (cards: CardIndex) =>
    planFor(
      cards,
      rt.learning.states,
      rt.learning.reviews,
      rt.learning.extraNew,
      studyScope,
      now(),
      currentOptions(rt.learning.options),
    );
  let session: StudySession = startSession(plan(index), rt.learning.states);
  return {
    mode: "learn",
    forgotten: () => 0,
    next() {
      const next = nextCard(session, now());
      return next.kind === "card" ? { cardId: next.cardId, queue: next.queue } : null;
    },
    async answer({ cardId, queue }, rating, durationMs) {
      const rated = await rateCard(rt, cardId, rating, durationMs);
      session = answerCard(session, {
        cardId,
        queue: queue ?? "due",
        eventId: rated.eventId,
        rating,
        durationMs,
        before: rated.before,
        after: rated.after,
      });
    },
    async undo() {
      const undone = undoLastAnswer(session);
      if (!undone) return;
      await undoRating(rt, undone.answer.eventId, undone.answer.cardId);
      session = undone.session;
    },
    counts: () => ({ ...sessionCounts(session), canUndo: session.answers.length > 0 }),
    refresh(cards, shown) {
      session = refreshSession(session, plan(cards), rt.learning.states, shown, now()).session;
    },
    waiting() {
      const next = nextCard(session, now());
      return next.kind === "done" && next.nextAt !== null ? { count: next.waiting, nextAt: next.nextAt } : null;
    },
    goal: () => (session.goal > 0 ? { today: doneTodayIn(session), goal: session.goal } : null),
    checkpoint: () => goalCheckpoint(session) !== null,
    keepGoing() {
      session = passGoal(session);
    },
  };
}

function practiceEngine(rt: Runtime, index: CardIndex, scope: LearningScope): Engine {
  const cards = index.cards.map((c) => ({
    id: c.id,
    deckId: c.deckId,
    limitKey: c.limitKey,
    chapter: index.card.get(c.id)?.note.chapter ?? null,
  }));
  const filter: PracticeFilter = {
    kind: scope.only ?? "all",
    ...(scope.deckId ? { deckId: scope.deckId } : {}),
    ...(scope.chapter !== undefined ? { chapter: scope.chapter } : {}),
  };
  const ids = practiceSelection(cards, rt.learning.states, rt.learning.reviews, filter);
  let practice: PracticeSession = startPractice(ids, String(rt.deps.clock.now()));
  return {
    mode: "practice",
    forgotten: () => 0,
    next: () => {
      const cardId = practice.queue[0];
      return cardId === undefined ? null : { cardId, queue: null };
    },
    async answer({ cardId }, rating) {
      practice = answerPractice(practice, cardId, rating > 1);
    },
    async undo() {
      practice = undoPractice(practice) ?? practice;
    },
    counts: () => ({ done: practice.finished, remaining: practice.queue.length, canUndo: practice.steps.length > 0 }),
    refresh(cards) {
      const keep = (id: CardId) => cards.card.has(id) && !rt.learning.states.get(id)?.suspended;
      practice = { ...practice, queue: practice.queue.filter(keep) };
    },
    waiting: () => null,
    goal: () => null,
    checkpoint: () => false,
    keepGoing: () => undefined,
  };
}

export function createLearningSession(rt: Runtime, scope: LearningScope): LearningSession {
  let index = cardIndex(rt.learning.decks, rt.learning.notes);
  const engine = scope.check
    ? checkEngine(rt, index, scope)
    : scope.practice
      ? practiceEngine(rt, index, scope)
      : scheduledEngine(rt, index, scope);
  const listeners = new Set<() => void>();
  let queue: Promise<void> = Promise.resolve();
  let shownAt = rt.deps.clock.now();
  let shown: Shown | null = null;

  const build = (): LearningSessionSnapshot => {
    const next = engine.next();
    // At the goal, the next card (or the wait for one) stays behind the checkpoint; with nothing left the session is simply done.
    const checkpoint = engine.checkpoint() && (next !== null || engine.waiting() !== null);
    shown = checkpoint ? null : next;
    const current = shown;
    const entry = current ? index.card.get(current.cardId) : undefined;
    const counts = engine.counts();
    return {
      card:
        current && entry
          ? {
              cardId: current.cardId,
              noteId: entry.note.id,
              deckId: entry.deck.id,
              face: cardFace(entry.note, entry.ord),
              deckTitle: entry.deck.title,
              moduleCode: entry.deck.moduleCode,
            }
          : null,
      preview:
        current && engine.mode === "learn"
          ? previewRatings(rt.learning.states.get(current.cardId) ?? newCardState(), {
              cardId: current.cardId,
              options: currentOptions(rt.learning.options),
              now: rt.deps.clock.now(),
            })
          : null,
      ...counts,
      waiting: current || checkpoint ? null : engine.waiting(),
      goal: engine.goal(),
      checkpoint,
      mode: engine.mode,
      forgotten: engine.forgotten(),
    };
  };
  let snapshot = build();
  const update = () => {
    snapshot = build();
    shownAt = rt.deps.clock.now();
    listeners.forEach((listener) => listener());
    rt.changed();
  };
  const enqueue = (work: () => Promise<void>): Promise<void> => {
    const next = queue.then(work).then(update);
    queue = next.catch(() => undefined);
    return next;
  };

  const session: LearningSession = {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    answer: (rating, durationMs) =>
      enqueue(async () => {
        if (!shown) return;
        // The sheet measures the answer time; without one, the time since the card was shown counts.
        await engine.answer(shown, rating, durationMs > 0 ? durationMs : rt.deps.clock.now() - shownAt);
      }),
    undo: () => enqueue(() => engine.undo()),
    keepGoing: () => enqueue(async () => engine.keepGoing()),
    setCard: (action) =>
      enqueue(async () => {
        if (!shown) return;
        const cardId = shown.cardId;
        await cardAction(rt, cardId, action);
        engine.refresh(index, null);
      }),
    refresh: () =>
      enqueue(async () => {
        index = cardIndex(rt.learning.decks, rt.learning.notes);
        engine.refresh(index, shown?.cardId ?? null);
      }),
    close() {
      listeners.clear();
      rt.sync.learningSessions.delete(session);
    },
  };
  rt.sync.learningSessions.add(session);
  return session;
}
