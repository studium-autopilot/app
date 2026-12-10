import { describe, expect, it } from "vitest";
import { newCardState, type CardState } from "./cardState";
import { createClock, stampEvent } from "./clock";
import { dayPlan, type PlanCard } from "./dayPlan";
import type { LearningEvent } from "./events";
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
import { collectionStats } from "./stats";

/** A tag of zeros: these tests read ids, not what keeps two devices' ids apart. */
const noTag = () => 0;

const MIN = 60_000;
const DAY = 86_400_000;
const NOW = Date.UTC(2026, 9, 17, 8, 0);
const OPTIONS = DEFAULT_LEARNING_OPTIONS;
const card = (id: string, limitKey = "B110", position = 0): PlanCard => ({ id, noteId: id, deckId: `d-${limitKey}`, limitKey, position, paused: false });

function events(list: [string, number, 1 | 2 | 3 | 4][], extra: (clock: ReturnType<typeof createClock>) => LearningEvent[] = () => []) {
  let clock = createClock("iphone");
  const out = [...list]
    .sort((a, b) => a[1] - b[1])
    .map(([cardId, t, rating]) => {
      const r = stampEvent(clock, t, { kind: "rate", cardId, rating, durationMs: 5000 }, noTag);
      clock = r.clock;
      return r.event;
    });
  return [...out, ...extra(clock)];
}

function answer(s: StudySession, states: Map<string, CardState>, now: number, rating: 1 | 2 | 3 | 4 = 3, options = OPTIONS) {
  const next = nextCard(s, now);
  if (next.kind !== "card") throw new Error("no card");
  const before = states.get(next.cardId);
  const after = rateCard(before ?? newCardState(), rating, { cardId: next.cardId, options, now });
  states.set(next.cardId, after);
  return { session: answerCard(s, { cardId: next.cardId, queue: next.queue, eventId: `e:${now}`, rating, durationMs: 90_000, before, after }), next };
}

describe("study session", () => {
  const cards = ["k000000", "k000001", "k000002", "k000003"].map((id, i) => card(id, "B110", i));
  const history = events([["k000002", NOW - 30 * DAY, 4], ["k000003", NOW - 30 * DAY, 4]]);
  const replayed = replay(history);
  const planNow = () => dayPlan({ cards, scope: { kind: "all" }, states: replayed.states, reviews: replayed.reviews, options: DEFAULT_LEARNING_OPTIONS, now: NOW });

  it("mixes new and due cards, brings learning steps back, and works 20 minutes ahead", () => {
    const states = new Map(replayed.states);
    let s = startSession(planNow(), states);
    const queues: string[] = [];
    let now = NOW;
    for (let i = 0; i < 4; i++) {
      const r = answer(s, states, now);
      s = r.session;
      queues.push(r.next.kind === "card" ? r.next.queue : "");
      now += 5000;
    }
    expect([...queues].sort()).toEqual(["due", "due", "new", "new"]);
    expect(queues).not.toEqual(["new", "new", "due", "due"]);
    expect(s.learning).toHaveLength(2);
    expect(nextCard(s, now)).toMatchObject({ kind: "card", queue: "learning" });
    expect([s.correct, s.timeMs]).toEqual([4, 4 * 60_000]);
    expect(sessionCounts(s)).toEqual({ done: 2, remaining: 2 });
  });

  it("undo puts the card back in front of its queue; done tells when the next step is due", () => {
    const states = new Map(replayed.states);
    const s = startSession(planNow(), states);
    const first = nextCard(s, NOW);
    const { session } = answer(s, states, NOW);
    const undone = undoLastAnswer(session);
    expect(undone?.answer.eventId).toBe(`e:${NOW}`);
    expect(nextCard(undone!.session, NOW)).toEqual(first);
    expect(undone!.session).toEqual(s);
    expect(undoLastAnswer(s)).toBeNull();
    const waiting: StudySession = { ...s, newQueue: [], dueQueue: [], learning: [{ id: "k000000", dueAt: NOW + 30 * MIN }] };
    expect(nextCard(waiting, NOW)).toEqual({ kind: "done", nextAt: NOW + 30 * MIN, waiting: 1 });
    expect(nextCard({ ...waiting, learning: [] }, NOW)).toEqual({ kind: "done", nextAt: null, waiting: 0 });
  });

  it("refreshes from another device's ratings and keeps counters and the card on screen while it's still due", () => {
    const states = new Map<string, CardState>();
    let s = startSession(dayPlan({ cards: cards.slice(0, 3), scope: { kind: "all" }, states, reviews: [], options: DEFAULT_LEARNING_OPTIONS, now: NOW }), states);
    expect(nextCard(s, NOW)).toMatchObject({ cardId: "k000000", queue: "new" });
    s = answer(s, states, NOW).session;
    const synced = replay(events([["k000000", NOW, 3], ["k000001", NOW + 1000, 4]]));
    const p = dayPlan({ cards: cards.slice(0, 3), scope: { kind: "all" }, states: synced.states, reviews: synced.reviews, options: DEFAULT_LEARNING_OPTIONS, now: NOW + 2000 });
    const r = refreshSession(s, p, synced.states, "k000001", NOW + 2000);
    expect(r.currentQueue).toBeNull();
    expect(r.session.newQueue).toEqual(["k000002"]);
    expect(r.session.learning.map((c) => c.id)).toContain("k000000");
    expect([r.session.answers.length, r.session.shown, r.session.start]).toEqual([1, { new: 1, due: 0 }, { new: 2, due: 0 }]);
    expect(refreshSession(s, p, synced.states, "k000002", NOW + 2000).currentQueue).toBe("new");
    expect(refreshSession(s, p, synced.states, "k000000", NOW + 2000).currentQueue).toBe("learning");
    expect(refreshSession(s, p, synced.states, null, NOW + 2000).currentQueue).toBeNull();
  });

  it("starts the counters anew when the refresh's plan is the next learning day's", () => {
    const states = new Map<string, CardState>();
    const planAt = (now: number) => dayPlan({ cards: cards.slice(0, 3), scope: { kind: "all" }, states, reviews: [], options: DEFAULT_LEARNING_OPTIONS, now });
    let s = startSession(planAt(NOW), states);
    s = answer(s, states, NOW).session;
    const tomorrow = planAt(NOW + DAY);
    expect(tomorrow.ends).not.toBe(s.ends);
    const r = refreshSession({ ...s, pastGoal: true }, tomorrow, states, null, NOW + DAY);
    expect([r.session.answers, r.session.shown, r.session.correct, r.session.timeMs, r.session.pastGoal]).toEqual([[], { new: 0, due: 0 }, 0, 0, false]);
  });
});

describe("session progress and the daily goal", () => {
  const cards = ["k000000", "k000001", "k000002"].map((id, i) => card(id, "B110", i));
  const plan = (states: ReadonlyMap<string, CardState>, now: number, options = OPTIONS, reviews: Parameters<typeof dayPlan>[0]["reviews"] = []) =>
    dayPlan({ cards, scope: { kind: "all" }, states, reviews, options, now });

  it("counts cards, not answers: Again keeps the total, a card is done once it leaves today's steps", () => {
    const states = new Map<string, CardState>();
    let s = startSession(plan(states, NOW), states);
    expect(sessionCounts(s)).toEqual({ done: 0, remaining: 3 });
    let now = NOW;
    s = answer(s, states, now, 1).session;
    s = answer(s, states, now, 1).session;
    expect(sessionCounts(s)).toEqual({ done: 0, remaining: 3 });
    s = answer(s, states, now, 4).session;
    expect(sessionCounts(s)).toEqual({ done: 1, remaining: 2 });
    for (let i = 0; i < 4; i++) {
      now += 2 * MIN;
      s = answer(s, states, now, 3).session;
    }
    expect([s.answers.length, sessionCounts(s)]).toEqual([7, { done: 3, remaining: 0 }]);
    expect(sessionCounts(undoLastAnswer(s)!.session)).toEqual({ done: 2, remaining: 1 });
  });

  it("leaves a learning step on a later day to that day instead of waiting for it", () => {
    const options = { ...OPTIONS, learningSteps: [1, 1440] };
    const states = new Map<string, CardState>();
    let s = startSession(plan(states, NOW, options), states);
    s = answer(s, states, NOW, 3, options).session;
    expect(states.get("k000000")?.phase).toBe("learning");
    expect(s.learning).toEqual([]);
    expect(sessionCounts(s)).toEqual({ done: 1, remaining: 2 });
    const done = { ...s, newQueue: [] };
    expect(nextCard(done, NOW)).toEqual({ kind: "done", nextAt: null, waiting: 0 });
    // Tomorrow's plan brings it back with its step.
    const tomorrow = plan(states, NOW + DAY, options);
    expect(tomorrow.learningNow).toContain("k000000");
    expect(startSession(tomorrow, states).learning.map((c) => c.id)).toContain("k000000");
  });

  it("counts the day's done cards for the plan: a card still in today's steps isn't done", () => {
    const r = replay(events([["k000000", NOW - 30 * MIN, 4], ["k000001", NOW - 20 * MIN, 1], ["k000002", NOW - 2 * DAY, 4]]));
    const p = plan(r.states, NOW, OPTIONS, r.reviews);
    expect([p.doneToday, p.goal, p.ends > NOW, p.ends - NOW <= DAY]).toEqual([1, 50, true, true]);
  });

  it("offers to stop once this session reaches the goal; going on, or a second round, doesn't ask again", () => {
    const options = { ...OPTIONS, dailyGoal: 2 };
    const states = new Map<string, CardState>();
    let s = startSession(plan(states, NOW, options), states);
    s = answer(s, states, NOW, 4, options).session;
    expect(goalCheckpoint(s)).toBeNull();
    s = answer(s, states, NOW, 4, options).session;
    expect(goalCheckpoint(s)).toEqual({ goal: 2, today: 2 });
    expect(nextCard(s, NOW)).toMatchObject({ kind: "card", cardId: "k000002" });
    expect(goalCheckpoint(undoLastAnswer(s)!.session)).toBeNull();
    const on = passGoal(s);
    expect(goalCheckpoint(on)).toBeNull();
    expect(goalCheckpoint(answer(on, states, NOW, 4, options).session)).toBeNull();
    expect(goalCheckpoint({ ...startSession(plan(states, NOW, options), states), doneBefore: 2 })).toBeNull();
    expect(goalCheckpoint({ ...s, goal: 0 })).toBeNull();
  });

  it("refreshing keeps the choice to go on and counts the cards done on another device toward the goal", () => {
    const options = { ...OPTIONS, dailyGoal: 2 };
    const states = new Map<string, CardState>();
    let s = startSession(plan(states, NOW, options), states);
    s = answer(s, states, NOW, 4, options).session;
    expect(goalCheckpoint(s)).toBeNull();
    const synced = replay(events([["k000000", NOW, 4], ["k000001", NOW + 1000, 4]]));
    const r = refreshSession(s, plan(synced.states, NOW + 2000, options, synced.reviews), synced.states, null, NOW + 2000);
    expect([r.session.doneBefore, sessionCounts(r.session)]).toEqual([1, { done: 1, remaining: 1 }]);
    expect(goalCheckpoint(r.session)).toEqual({ goal: 2, today: 2 });
    const on = refreshSession(passGoal(s), plan(synced.states, NOW + 2000, options, synced.reviews), synced.states, null, NOW + 2000);
    expect(goalCheckpoint(on.session)).toBeNull();
  });
});

describe("practice", () => {
  const cards: PracticeCard[] = [
    { id: "a", deckId: "d1", limitKey: "B110", chapter: "K1" },
    { id: "b", deckId: "d1", limitKey: "B110", chapter: "K1" },
    { id: "c", deckId: "d1", limitKey: "B110", chapter: "K2" },
    { id: "d", deckId: "d2", limitKey: "S100", chapter: null },
  ];
  const log = events([["a", NOW - 2 * DAY, 1], ["a", NOW - 2 * DAY + MIN, 3], ["c", NOW - DAY, 3], ["d", NOW - DAY, 1]], (clock) => [
    stampEvent(clock, NOW - MIN, { kind: "suspend", cardId: "d" }, noTag).event,
  ]);
  const r = replay(log);

  it("selects by module, deck, chapter, failed cards and leeches; suspended cards stay out", () => {
    const pick = (f: Parameters<typeof practiceSelection>[3]) => practiceSelection(cards, r.states, r.reviews, f);
    expect(pick({ kind: "all" })).toEqual(["a", "b", "c"]);
    expect(pick({ kind: "all", limitKey: "B110", chapter: "K2" })).toEqual(["c"]);
    expect(pick({ kind: "failed" })).toEqual(["a"]);
    expect(pick({ kind: "leech" })).toEqual([]);
  });

  it("shuffles with a seed, repeats Again after four cards, and undoes", () => {
    expect(startPractice(["a", "b", "c", "d"], "7").queue).toEqual(startPractice(["a", "b", "c", "d"], "7").queue);
    const p = startPractice(["a", "b", "c"], "1");
    const [x, y, z] = p.queue as [string, string, string];
    const p1 = answerPractice(p, x, false);
    expect(p1.queue).toEqual([y, z, x]);
    const p2 = answerPractice(p1, y, true);
    expect(p2.queue).toEqual([z, x]);
    expect(undoPractice(p2)).toEqual(p1);
    expect(undoPractice(p1)).toEqual(p);
    let q = p;
    for (const id of [x, y, z]) q = answerPractice(q, id, id !== x);
    q = answerPractice(q, x, true);
    expect([q.queue.length, q.finished, q.correct]).toEqual([0, 3, 2]);
    const long = startPractice(["f0", "f1", "f2", "f3", "f4", "f5"], "1");
    const first = long.queue[0] as string;
    expect(answerPractice(long, first, false).queue.indexOf(first)).toBe(4);
  });
});

describe("stats", () => {
  it("counts today, recall rate, inventory and forecast; paused decks count apart", () => {
    const log = events(
      [["a", NOW - 40 * DAY, 4], ["a", NOW - 30 * MIN, 3], ["b", NOW - 40 * DAY, 4], ["b", NOW - 20 * MIN, 1], ["c", NOW - 40 * DAY, 4], ["e", NOW - 29 * DAY, 3]],
      (clock) => [stampEvent(clock, NOW - MIN, { kind: "suspend", cardId: "c" }, noTag).event],
    );
    const r = replay(log);
    const today = r.reviews[r.reviews.length - 1]!.day;
    const s = collectionStats(["a", "b", "c", "d"].map((id) => ({ id, paused: false })).concat({ id: "e", paused: true }), r.states, r.reviews, today, 4);
    expect(s.today).toMatchObject({ reviews: 2, correct: 1, newCards: 0 });
    expect(s.history.at(-1)).toBe(s.today);
    expect(s.history.at(-41)).toMatchObject({ reviews: 3, correct: 3, newCards: 3 });
    expect(s.history.reduce((n, d) => n + d.reviews, 0)).toBe(6);
    expect(s.streak).toBe(1);
    expect(s.retention).toEqual({ correct: 1, total: 2 });
    expect(s.inventory).toEqual({ new: 1, learning: 1, young: 0, mature: 1, suspended: 1, paused: 1 });
    expect([s.forecast.length, s.forecast.reduce((x, y) => x + y, 0), s.forecast[0]]).toEqual([31, 1, 1]);
    expect(s.leeches).toBe(0);
  });
});
