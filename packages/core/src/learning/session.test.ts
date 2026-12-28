import { describe, expect, it } from "vitest";
import { newCardState, type CardState } from "./cardState";
import { checkOverview, checkRound } from "./check";
import { createClock, stampEvent } from "./clock";
import { dayPlan, type PlanCard } from "./dayPlan";
import { DEFAULT_LEARNING_OPTIONS } from "./options";
import { answerPractice, practiceSelection, startPractice, undoPractice, type PracticeCard } from "./practice";
import { replay } from "./replay";
import { goodPath } from "./goodPath";
import { rateCard } from "./scheduler";
import {
  answerCard,
  goalCheckpoint,
  nextCard,
  passGoal,
  refreshSession,
  sessionCounts,
  sessionSummary,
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

  it("shows another waiting card before the one just answered, and that one again when it is alone", () => {
    const states = new Map<string, CardState>();
    const start = (n: number) =>
      startSession(
        dayPlan({
          cards: cards.slice(0, n),
          scope: { kind: "all" },
          states: new Map(),
          reviews: [],
          options: OPTIONS,
          now: NOW,
        }),
        new Map(),
      );
    // Gut sends the first card ten minutes ahead, Nochmal the second only one: it would be up again at once.
    let s = answer(start(2), states, NOW, 3).session;
    const second = answer(s, states, NOW + 1000, 1);
    s = second.session;
    const after = nextCard(s, NOW + 2000);
    expect(after.kind === "card" && after.cardId).not.toBe(second.next.cardId);
    // Due by the clock, it comes first again.
    expect(nextCard(s, NOW + 70_000)).toMatchObject({ cardId: second.next.cardId });
    const alone = answer(start(1), new Map(), NOW, 1).session;
    expect(nextCard(alone, NOW + 1000)).toMatchObject({ kind: "card", cardId: cards[0]!.id });
  });

  it("sums a session up: answers, known ones, time and the cards that became learnt", () => {
    const states = new Map<string, CardState>();
    let s = startSession(
      dayPlan({ cards: cards.slice(0, 1), scope: { kind: "all" }, states, reviews: [], options: OPTIONS, now: NOW }),
      states,
    );
    s = answer(s, states, NOW, 1).session;
    s = answer(s, states, NOW + 60_000, 4).session;
    expect(sessionSummary(s)).toEqual({ answers: 2, correct: 1, timeMs: 120_000, learnt: 0 });
    const last = s.answers[1]!;
    const learnt = { ...last.after, phase: "review" as const, stability: 30 };
    const learned: StudySession = { ...s, answers: [s.answers[0]!, { ...last, after: learnt }] };
    expect(sessionSummary(learned).learnt).toBe(1);
    // Known before it was asked: nothing new.
    expect(sessionSummary({ ...learned, answers: [{ ...last, before: learnt, after: learnt }] }).learnt).toBe(0);
  });

  it("asks one side of a note per check round, and calls shaky what falls below the student's own target", () => {
    const today = NOW - 40 * DAY;
    const state = rateCard(newCardState(), 4, { cardId: "k1", options: { ...OPTIONS, fuzz: false }, now: today });
    const learnt: CardState = { ...state, stability: 40 };
    const both = [card("k1"), { ...card("k1-r"), noteId: "k1" }, card("k2")];
    const states = new Map(both.map((c) => [c.id, learnt]));
    const input = { cards: both, scope: { kind: "all" } as const, states, now: NOW, dayStartHour: 4 };
    const round = checkRound({ ...input, desiredRetention: 0.9 });
    expect(round).toHaveLength(2);
    expect(round).toContain("k2");
    expect(checkOverview({ ...input, desiredRetention: 0.95 })).toEqual({ learnt: 3, open: 3, shaky: 3 });
    expect(checkOverview({ ...input, desiredRetention: 0.8 }).shaky).toBe(0);
  });

  it("tells the days an always known card takes to learnt, shorter apart for a higher target", () => {
    expect(goodPath(OPTIONS)).toEqual([2, 7]);
    expect(goodPath({ ...OPTIONS, desiredRetention: 0.97 })).toEqual([1, 2, 4]);
    expect(goodPath({ ...OPTIONS, learningSteps: [] })).toEqual([2, 7]);
    // Learning steps of days are waits too; those of minutes are not.
    expect(goodPath({ ...OPTIONS, learningSteps: [1440, 7 * 1440] })[0]).toBe(7);
    // Every choice of the options sheet ends.
    for (const desiredRetention of [0.7, 0.99])
      expect(goodPath({ ...OPTIONS, desiredRetention }).length).toBeLessThan(12);
  });
});
