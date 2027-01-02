/**
 * `LearningSession` controllers for the full-screen sheet: a scheduled session on core's day plan and session functions
 * (`startSession`, `nextCard`, `answerCard`, `undoLastAnswer`), every rating written to the log; practice ("Üben"), which goes
 * through a selection without scheduling and writes nothing; or a check ("Abfragen", `learningCheck.ts`). Answers are queued, so a
 * fast double tap can't interleave. A rating always goes to the card on screen: the next card is chosen when the snapshot is built,
 * never again at answer time, when a learning step may have fallen due in the meantime. `showing` counts the times a card was put
 * on screen, so the sheet hides the answer again even when the same card comes straight back. The card on screen can be suspended
 * or buried, and Rückgängig takes that back like an answer, in the order things happened; after that, after the student edits a
 * note, and after a sync brought another device's cards or ratings (the open sessions are in `Runtime.learningSessions`), the
 * session plans again (`refreshSession`) and keeps its counters. With steps longer than the 20 minutes a step may come early, the
 * session can run out while steps are still pending today: it says when they come back. Progress counts cards (`sessionCounts`);
 * when the session reaches the daily goal it shows no card until the student goes on (`keepGoing`) or closes. At its end it offers
 * more where there is more (`more`): new cards a daily limit held back, or another round of learnt ones.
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
  sessionSummary,
  startPractice,
  startSession,
  undoLastAnswer,
  undoPractice,
  type CardId,
  type PracticeFilter,
  type PracticeSession,
  type QueueKind,
  type SessionSummary,
  type StudySession,
} from "@studium-autopilot/core";
import type {
  LearningScope,
  LearningSession,
  LearningSessionSnapshot,
  MoreCards,
  SessionMode,
} from "../state/learning";
import { freeNewCards, MORE_NEW } from "./cardActions";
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
  /** Remembers the queues as they are; the result puts them back (undoing a suspended or buried card). */
  hold(): () => void;
  /** What `goOn` would bring once nothing is left to show. */
  more(): MoreCards | null;
  goOn(): Promise<void>;
  summary(): SessionSummary;
  mode: SessionMode;
}

function scheduledEngine(rt: Runtime, index: CardIndex, scope: LearningScope): Engine {
  const now = () => rt.deps.clock.now();
  const studyScope = studyScopeOf(scope);
  let latest = index;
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
      latest = cards;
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
    hold() {
      const held = session;
      return () => {
        // The choice to go on past the goal stays; in a new learning day the held queues are yesterday's.
        if (held.ends === session.ends) session = { ...held, pastGoal: session.pastGoal };
      };
    },
    more() {
      const count = Math.min(MORE_NEW, plan(latest).heldBack.length);
      return count ? { kind: "new", count } : null;
    },
    async goOn() {
      await freeNewCards(rt, studyScope);
      session = refreshSession(session, plan(latest), rt.learning.states, null, now()).session;
    },
    summary: () => sessionSummary(session),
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
    ...(scope.limitKey ? { limitKey: scope.limitKey } : {}),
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
    hold() {
      const held = practice;
      return () => {
        practice = held;
      };
    },
    more: () => null,
    goOn: async () => undefined,
    summary: () => ({ answers: practice.steps.length, correct: practice.correct, timeMs: 0, learnt: 0 }),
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
  let showing = 0;
  /** What Rückgängig takes back, latest last: an answer the engine keeps, or a card suspended or buried here. */
  let history: ("answer" | { cardId: CardId; eventId: string; restore: () => void })[] = [];

  /** `moved`: something was answered or done, so whatever is shown now is shown anew. */
  const build = (moved: boolean): LearningSessionSnapshot => {
    const before = shown?.cardId;
    const next = engine.next();
    // At the goal, the next card (or the wait for one) stays behind the checkpoint; with nothing left the session is simply done.
    const checkpoint = engine.checkpoint() && (next !== null || engine.waiting() !== null);
    shown = checkpoint ? null : next;
    const current = shown;
    if (moved || current?.cardId !== before) showing++;
    const entry = current ? index.card.get(current.cardId) : undefined;
    const counts = engine.counts();
    const waiting = current || checkpoint ? null : engine.waiting();
    return {
      showing,
      card:
        current && entry
          ? {
              cardId: current.cardId,
              noteId: entry.note.id,
              deckId: entry.deck.id,
              face: cardFace(entry.note, entry.ord),
              deckTitle: entry.deck.title,
              moduleCode: entry.deck.moduleCode,
              chapter: entry.note.chapter,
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
      canUndo: history.length > 0,
      waiting,
      goal: engine.goal(),
      checkpoint,
      mode: engine.mode,
      forgotten: engine.forgotten(),
      more: current || checkpoint ? null : engine.more(),
      summary: engine.summary(),
    };
  };
  let snapshot = build(true);
  const update = (moved: boolean) => {
    // Past the end of the learning day yesterday's answers are gone from the engine; a card suspended before can still come back.
    if (!engine.counts().canUndo) history = history.filter((entry) => entry !== "answer");
    snapshot = build(moved);
    shownAt = rt.deps.clock.now();
    listeners.forEach((listener) => listener());
    rt.changed();
  };
  const enqueue = (work: () => Promise<void>, moved = true): Promise<void> => {
    const next = queue.then(work).then(() => update(moved));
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
        history.push("answer");
      }),
    undo: () =>
      enqueue(async () => {
        const last = history[history.length - 1];
        if (!last) return;
        if (last === "answer") await engine.undo();
        else {
          await undoRating(rt, last.eventId, last.cardId);
          last.restore();
          engine.refresh(index, null);
        }
        history.pop();
      }),
    keepGoing: () => enqueue(async () => engine.keepGoing()),
    // A second tap finds the offer taken.
    goOn: () => enqueue(async () => (snapshot.more ? engine.goOn() : undefined)),
    setCard: (action) =>
      enqueue(async () => {
        if (!shown) return;
        const cardId = shown.cardId;
        const restore = engine.hold();
        const eventId = await cardAction(rt, cardId, action);
        engine.refresh(index, null);
        history.push({ cardId, eventId, restore });
      }),
    refresh: () =>
      enqueue(async () => {
        index = cardIndex(rt.learning.decks, rt.learning.notes);
        engine.refresh(index, shown?.cardId ?? null);
      }, false),
    close() {
      listeners.clear();
      rt.sync.learningSessions.delete(session);
    },
  };
  rt.sync.learningSessions.add(session);
  return session;
}
