/**
 * A study session over a day plan: due learning steps first, otherwise new and due cards mixed evenly, otherwise learning steps
 * up to 20 minutes ahead. A card that lands in a learning step comes back through the learning queue while the step falls on
 * today; a step on a later day is tomorrow's. Undo takes back the last answer (the app writes an `undo` event for it). All
 * functions return a new session.
 *
 * Progress counts cards, not answers: a card is done once it leaves today's queues, so "done / total" keeps its total while
 * Again sends cards round the learning steps. The daily goal counts done cards of the whole day; when this session reaches it,
 * `goalCheckpoint` offers to stop, once, and `passGoal` goes on.
 */
import { isLearningPhase, type CardState } from "./cardState";
import { LEARN_AHEAD_MS, type DayPlan } from "./dayPlan";
import { MAX_ANSWER_MS, type CardId, type EventId } from "./events";
import type { Rating } from "./fsrs";
import { isLearnt } from "./stage";

export type QueueKind = "new" | "due" | "learning";

export interface SessionAnswer {
  cardId: CardId;
  queue: QueueKind;
  eventId: EventId;
  rating: Rating;
  durationMs: number;
  /** State before the answer (undefined for a card never rated) and after it. */
  before: CardState | undefined;
  after: CardState;
}

export interface StudySession {
  newQueue: CardId[];
  dueQueue: CardId[];
  /** Learning steps due before the day ends. */
  learning: { id: CardId; dueAt: number }[];
  /** Cards in the new and due queues at the start, for mixing them evenly. */
  start: { new: number; due: number };
  shown: { new: number; due: number };
  answers: SessionAnswer[];
  correct: number;
  timeMs: number;
  /** The instant the learning day ends. */
  ends: number;
  /** Daily goal in cards (0: none), and the cards done today outside this session's answers. */
  goal: number;
  doneBefore: number;
  /** The student chose to go on after the goal. */
  pastGoal: boolean;
}

export type NextCard =
  | { kind: "card"; cardId: CardId; queue: QueueKind }
  /** Nothing left now; `nextAt` is when the next learning step today is due (null if none). */
  | { kind: "done"; nextAt: number | null; waiting: number };

const todaysSteps = (cards: { id: CardId; dueAt: number }[], ends: number) => cards.filter((c) => c.dueAt < ends);

function learningOf(plan: DayPlan, states: ReadonlyMap<CardId, CardState>): { id: CardId; dueAt: number }[] {
  return todaysSteps(
    [...plan.learningNow, ...plan.learningLater].map((id) => ({ id, dueAt: states.get(id)?.dueAt ?? 0 })),
    plan.ends,
  );
}

export function startSession(plan: DayPlan, states: ReadonlyMap<CardId, CardState>): StudySession {
  return {
    newQueue: [...plan.new],
    dueQueue: [...plan.due],
    learning: learningOf(plan, states),
    start: { new: plan.new.length, due: plan.due.length },
    shown: { new: 0, due: 0 },
    answers: [],
    correct: 0,
    timeMs: 0,
    ends: plan.ends,
    goal: plan.goal,
    doneBefore: plan.doneToday,
    pastGoal: false,
  };
}

const firstLearning = (s: StudySession, except?: CardId) =>
  s.learning.reduce<{ id: CardId; dueAt: number } | null>(
    (best, c) => (c.id !== except && (!best || c.dueAt < best.dueAt) ? c : best),
    null,
  );

export function nextCard(s: StudySession, now: number): NextCard {
  const first = firstLearning(s);
  if (first && first.dueAt <= now) return { kind: "card", cardId: first.id, queue: "learning" };
  const nextNew = s.newQueue[0];
  const nextDue = s.dueQueue[0];
  if (nextNew !== undefined || nextDue !== undefined) {
    const share = s.start.new / Math.max(1, s.start.new + s.start.due);
    const shown = s.shown.new + s.shown.due;
    const takeNew = nextNew !== undefined && (nextDue === undefined || s.shown.new < Math.round(share * (shown + 1)));
    return takeNew
      ? { kind: "card", cardId: nextNew as CardId, queue: "new" }
      : { kind: "card", cardId: nextDue as CardId, queue: "due" };
  }
  if (first && first.dueAt <= now + LEARN_AHEAD_MS) {
    // Ahead of time, another waiting card goes before the one just answered: seen again at once, it tests nothing.
    const last = s.answers[s.answers.length - 1]?.cardId;
    const other = first.id === last ? firstLearning(s, last) : null;
    const next = other && other.dueAt <= now + LEARN_AHEAD_MS ? other : first;
    return { kind: "card", cardId: next.id, queue: "learning" };
  }
  return { kind: "done", nextAt: first ? first.dueAt : null, waiting: s.learning.length };
}

/**
 * Cards of the session: `done` were answered here and don't come back today, `remaining` still come today (unseen, or in a
 * learning step). Again keeps a card in `remaining`, so `done + remaining` stays put while the session runs.
 */
export function sessionCounts(s: StudySession): { done: number; remaining: number } {
  const open = new Set<CardId>([...s.newQueue, ...s.dueQueue, ...s.learning.map((c) => c.id)]);
  let done = 0;
  for (const id of new Set(s.answers.map((a) => a.cardId))) if (!open.has(id)) done++;
  return { done, remaining: open.size };
}

/** What the session's end says: its answers, how many weren't Again, how long they took and the cards that became learnt here. */
export interface SessionSummary {
  answers: number;
  correct: number;
  timeMs: number;
  learnt: number;
}

export function sessionSummary(s: StudySession): SessionSummary {
  const before = new Map<CardId, boolean>();
  const after = new Map<CardId, boolean>();
  for (const a of s.answers) {
    if (!before.has(a.cardId)) before.set(a.cardId, isLearnt(a.before));
    after.set(a.cardId, isLearnt(a.after));
  }
  let learnt = 0;
  for (const [id, now] of after) if (now && !before.get(id)) learnt++;
  return { answers: s.answers.length, correct: s.correct, timeMs: s.timeMs, learnt };
}

/** Cards done today, this session's included. */
export const doneTodayIn = (s: StudySession): number => s.doneBefore + sessionCounts(s).done;

/**
 * The goal was reached in this session and the student hasn't chosen to go on: `today` cards done of `goal`. Not when the goal
 * was already reached before the session began (a second round the student started on purpose).
 */
export function goalCheckpoint(s: StudySession): { goal: number; today: number } | null {
  if (!(s.goal > 0) || s.pastGoal || s.doneBefore >= s.goal) return null;
  const today = doneTodayIn(s);
  return today >= s.goal ? { goal: s.goal, today } : null;
}

export const passGoal = (s: StudySession): StudySession => ({ ...s, pastGoal: true });

/** Whether the state is a learning step this session still shows. */
const stepToday = (state: CardState, ends: number) => isLearningPhase(state) && !state.suspended && state.dueAt < ends;

export function answerCard(s: StudySession, answer: SessionAnswer): StudySession {
  const durationMs = Math.min(Math.max(0, answer.durationMs), MAX_ANSWER_MS);
  const learning = s.learning.filter((c) => c.id !== answer.cardId);
  if (stepToday(answer.after, s.ends)) learning.push({ id: answer.cardId, dueAt: answer.after.dueAt });
  return {
    ...s,
    newQueue: answer.queue === "new" ? s.newQueue.filter((id) => id !== answer.cardId) : s.newQueue,
    dueQueue: answer.queue === "due" ? s.dueQueue.filter((id) => id !== answer.cardId) : s.dueQueue,
    learning,
    shown: {
      new: s.shown.new + (answer.queue === "new" ? 1 : 0),
      due: s.shown.due + (answer.queue === "due" ? 1 : 0),
    },
    answers: [...s.answers, { ...answer, durationMs }],
    correct: s.correct + (answer.rating > 1 ? 1 : 0),
    timeMs: s.timeMs + durationMs,
  };
}

/** Takes back the last answer: the card goes back to the front of its queue. The app writes `undo` for `answer.eventId`. */
export function undoLastAnswer(s: StudySession): { session: StudySession; answer: SessionAnswer } | null {
  const answer = s.answers[s.answers.length - 1];
  if (!answer) return null;
  const learning = s.learning.filter((c) => c.id !== answer.cardId);
  if (answer.before && stepToday(answer.before, s.ends))
    learning.push({ id: answer.cardId, dueAt: answer.before.dueAt });
  const session: StudySession = {
    ...s,
    newQueue: answer.queue === "new" ? [answer.cardId, ...s.newQueue] : s.newQueue,
    dueQueue: answer.queue === "due" ? [answer.cardId, ...s.dueQueue] : s.dueQueue,
    learning,
    shown: {
      new: s.shown.new - (answer.queue === "new" ? 1 : 0),
      due: s.shown.due - (answer.queue === "due" ? 1 : 0),
    },
    answers: s.answers.slice(0, -1),
    correct: s.correct - (answer.rating > 1 ? 1 : 0),
    timeMs: s.timeMs - answer.durationMs,
  };
  return { session, answer };
}

/**
 * Rebuilds the queues from a new day plan (another device's ratings arrived, cards changed, a new learning day began) and keeps
 * counters, answers and the choice to go on past the goal. `current` = the card on screen: its queue in the new session, or null
 * when it is no longer due.
 */
export function refreshSession(
  old: StudySession,
  plan: DayPlan,
  states: ReadonlyMap<CardId, CardState>,
  current: CardId | null,
  now: number,
): { session: StudySession; currentQueue: QueueKind | null } {
  const fresh = startSession(plan, states);
  // Past the end of the learning day the plan is a new day's: yesterday's counters, answers and choice stay with yesterday.
  const kept: StudySession =
    plan.ends !== old.ends
      ? fresh
      : {
          ...fresh,
          start: { new: fresh.newQueue.length + old.shown.new, due: fresh.dueQueue.length + old.shown.due },
          shown: old.shown,
          answers: old.answers,
          correct: old.correct,
          timeMs: old.timeMs,
          pastGoal: old.pastGoal,
        };
  // The plan's count holds this session's done cards too; the other ones were done elsewhere or before.
  const session: StudySession = { ...kept, doneBefore: Math.max(0, plan.doneToday - sessionCounts(kept).done) };
  let currentQueue: QueueKind | null = null;
  if (current !== null) {
    if (session.newQueue.includes(current)) currentQueue = "new";
    else if (session.dueQueue.includes(current)) currentQueue = "due";
    else if (session.learning.some((c) => c.id === current && c.dueAt <= now + LEARN_AHEAD_MS))
      currentQueue = "learning";
  }
  return { session, currentQueue };
}
