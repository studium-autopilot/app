import { describe, expect, it } from "vitest";
import { newCardState, type CardState } from "./cardState";
import { createClock, stampEvent } from "./clock";
import { dayPlan, type PlanCard } from "./dayPlan";
import { DEFAULT_LEARNING_OPTIONS } from "./options";
import { answerPractice, practiceSelection, startPractice, undoPractice, type PracticeCard } from "./practice";
import { replay } from "./replay";
import { rateCard } from "./scheduler";
import {
  answerCard,
  goalCheckpoint,
  nextCard,
  passGoal,
  refreshSession,
  sessionCounts,
  startSession,
  undoLastAnswer,
  type StudySession,
} from "./session";

const noTag = () => 0;
const DAY = 86_400_000;
const NOW = Date.UTC(2026, 9, 17, 8, 0);
const OPTIONS = DEFAULT_LEARNING_OPTIONS;
const card = (id: string, limitKey = "B110", position = 0): PlanCard => ({
  id,
  noteId: id,
  deckId: `d-${limitKey}`,
  limitKey,
  position,
  paused: false,
});

function rateEvents(list: [string, number, 1 | 2 | 3 | 4][]) {
  let clock = createClock("iphone");
  return [...list]
    .sort((a, b) => a[1] - b[1])
    .map(([cardId, t, rating]) => {
      const r = stampEvent(clock, t, { kind: "rate", cardId, rating, durationMs: 5000 }, noTag);
      clock = r.clock;
      return r.event;
    });
}

function answer(
  s: StudySession,
  states: Map<string, CardState>,
  now: number,
  rating: 1 | 2 | 3 | 4 = 3,
  options = OPTIONS,
) {
  const next = nextCard(s, now);
  if (next.kind !== "card") throw new Error("no card");
  const before = states.get(next.cardId);
  const after = rateCard(before ?? newCardState(), rating, { cardId: next.cardId, options, now });
  states.set(next.cardId, after);
  return {
    session: answerCard(s, {
      cardId: next.cardId,
      queue: next.queue,
      eventId: `e:${now}`,
      rating,
      durationMs: 90_000,
      before,
      after,
    }),
    next,
  };
}

describe("study session and practice", () => {
  const cards = ["k000000", "k000001", "k000002", "k000003"].map((id, i) => card(id, "B110", i));

  it("mixes new/due cards, tracks counts, supports undo, and resets on the next learning day", () => {
    const replayed = replay(
      rateEvents([
        ["k000002", NOW - 30 * DAY, 4],
        ["k000003", NOW - 30 * DAY, 4],
      ]),
    );
    const states = new Map(replayed.states);
    const plan = dayPlan({
      cards,
      scope: { kind: "all" },
      states,
      reviews: replayed.reviews,
      options: OPTIONS,
      now: NOW,
    });
    const initial = startSession(plan, states);
    const first = nextCard(initial, NOW);
    let s = answer(initial, states, NOW).session;
    expect(undoLastAnswer(s)?.session).toEqual(initial);
    expect(nextCard(undoLastAnswer(s)!.session, NOW)).toEqual(first);
    s = answer(initial, new Map(replayed.states), NOW, 4).session;
    expect(sessionCounts(s)).toEqual({ done: 1, remaining: 3 });

    const tomorrow = dayPlan({
      cards,
      scope: { kind: "all" },
      states: new Map(),
      reviews: [],
      options: OPTIONS,
      now: NOW + DAY,
    });
    const reset = refreshSession({ ...s, pastGoal: true }, tomorrow, new Map(), null, NOW + DAY);
    expect([reset.session.answers.length, reset.session.pastGoal]).toEqual([0, false]);
  });

  it("triggers the daily goal checkpoint once and passes on request", () => {
    const options = { ...OPTIONS, dailyGoal: 2 };
    const states = new Map<string, CardState>();
    let s = startSession(
      dayPlan({ cards: cards.slice(0, 3), scope: { kind: "all" }, states, reviews: [], options, now: NOW }),
      states,
    );
    s = answer(s, states, NOW, 4, options).session;
    expect(goalCheckpoint(s)).toBeNull();
    s = answer(s, states, NOW, 4, options).session;
    expect(goalCheckpoint(s)).toEqual({ goal: 2, today: 2 });
    expect(goalCheckpoint(passGoal(s))).toBeNull();
  });

  it("filters practice cards, repeats Again, and supports undo", () => {
    const pCards: PracticeCard[] = [
      { id: "a", deckId: "d1", limitKey: "B110", chapter: "K1" },
      { id: "b", deckId: "d1", limitKey: "B110", chapter: "K2" },
    ];
    const r = replay(rateEvents([["a", NOW - 2 * DAY, 1]]));
    expect(practiceSelection(pCards, r.states, r.reviews, { kind: "failed" })).toEqual(["a"]);
    const p = startPractice(["a", "b", "c"], "1");
    const [x, y, z] = p.queue as [string, string, string];
    const p1 = answerPractice(p, x, false);
    expect(p1.queue).toEqual([y, z, x]);
    expect(undoPractice(p1)).toEqual(p);
  });
});
