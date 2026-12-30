import { describe, expect, it } from "vitest";
import { newCardState, type CardState } from "./cardState";
import { checkOverview, checkRound } from "./check";
import { learningDay, learningDayStart } from "./day";
import { dayPlan, moreNew, NO_EXTRA, type PlanCard, type StudyScope } from "./dayPlan";
import { beforeExam, MOST_NEW_A_DAY, newPerDay } from "./examPrep";
import { DEFAULT_LEARNING_OPTIONS, type LearningOptions } from "./options";
import { reviewDay } from "./stage";

const NOW = Date.UTC(2026, 10, 9, 9, 0);
const TODAY = learningDay(NOW, 4);

const cards = (module: string, n: number, from = 0): PlanCard[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `${module}${i}`,
    noteId: `${module}${i}`,
    deckId: module,
    limitKey: module,
    position: from + i,
    paused: false,
  }));

const review = (stability: number, last: number, days: number): CardState => ({
  ...newCardState(),
  phase: "review",
  stability,
  difficulty: 5,
  intervalDays: days,
  dueDay: last + days,
  dueAt: learningDayStart(last + days, 4),
  lastReviewAt: learningDayStart(last, 4) + 1,
  reps: 3,
});

const plan = (
  all: PlanCard[],
  exams: [string, number][],
  options: Partial<LearningOptions> = {},
  scope: StudyScope = { kind: "all" },
  extraNew = NO_EXTRA,
) =>
  dayPlan({
    extraNew,
    cards: all,
    scope,
    states: new Map(),
    reviews: [],
    options: { ...DEFAULT_LEARNING_OPTIONS, ...options },
    now: NOW,
    exams: new Map(exams.map(([key, days]) => [key, TODAY + days])),
  });

describe("newPerDay", () => {
  it("has every card in ten days before the exam, and late in the first half of what is left", () => {
    expect(newPerDay(300, 40)).toBe(10);
    expect(newPerDay(80, 8)).toBe(20);
    expect(newPerDay(5, 1)).toBe(5);
    expect(newPerDay(5, 0)).toBe(0);
    expect(newPerDay(0, 40)).toBe(0);
  });
});

describe("new cards before an exam", () => {
  it("go over the limits by what the exam needs, that module's first", () => {
    const all = [...cards("S100", 300), ...cards("B180", 300, 300)];
    const p = plan(all, [["B180", 20]]);
    expect(p.pace.get("B180")).toBe(30);
    expect(p.new).toHaveLength(30);
    expect(p.new.every((id) => id.startsWith("B180"))).toBe(true);
    // Without an exam: twenty in all, from both in turn.
    expect(plan(all, []).new.filter((id) => id.startsWith("S100"))).toHaveLength(10);
  });

  it("stay within the limits while those bring every card in time, and within what one can learn", () => {
    expect(plan(cards("S100", 100), [["S100", 60]]).new).toHaveLength(20);
    const crammed = plan(cards("S100", 500), [["S100", 6]]);
    expect(crammed.new).toHaveLength(MOST_NEW_A_DAY);
    expect(crammed.pace.get("S100")).toBeGreaterThan(MOST_NEW_A_DAY);
  });

  it("don't come where the student wants none", () => {
    expect(plan(cards("S100", 300), [["S100", 20]], { newPerModule: 0 }).new).toHaveLength(0);
    expect(plan(cards("S100", 300), [["S100", 20]], { newTotal: 0 }).new).toHaveLength(0);
  });

  /** A plan once the cards `done` were learnt for the first time today. */
  const after = (
    all: PlanCard[],
    done: readonly string[],
    exams: [string, number][],
    extraNew = NO_EXTRA,
    options: Partial<LearningOptions> = {},
    scope: StudyScope = { kind: "all" },
  ) =>
    dayPlan({
      cards: all,
      scope,
      states: new Map(done.map((id) => [id, review(3, TODAY, 3)])),
      reviews: done.map((cardId) => ({
        eventId: cardId,
        cardId,
        t: NOW,
        day: TODAY,
        rating: 4 as const,
        phaseBefore: "new" as const,
        intervalBefore: 0,
        intervalAfter: 3,
        durationMs: 0,
      })),
      options: { ...DEFAULT_LEARNING_OPTIONS, ...options },
      now: NOW,
      exams: new Map(exams.map(([key, days]) => [key, TODAY + days])),
      extraNew,
    });

  it("still get their whole number once another module is finished for its exam", () => {
    const all = [...cards("A", 10), ...cards("B", 30, 10)];
    const exams: [string, number][] = [
      ["A", 1],
      ["B", 1],
    ];
    expect(plan(all, exams).new).toHaveLength(40);
    const done = all.slice(0, 10).map((c) => c.id);
    expect(after(all, done, exams).new).toHaveLength(30);
  });

  it("aren't displaced by siblings that have to wait for another day", () => {
    const gaps = cards("B", 40).map((card, i) => ({ ...card, noteId: `n${Math.floor(i / 4)}` }));
    const singles = cards("B", 40, 40).map((card) => ({ ...card, id: `s${card.id}`, noteId: `s${card.id}` }));
    const p = plan([...gaps, ...singles, ...cards("S100", 100, 80)], [["B", 14]]);
    const need = p.pace.get("B")!;
    expect(need).toBeGreaterThan(10);
    expect(p.new.slice(0, need).every((id) => !id.startsWith("S100"))).toBe(true);
    expect(p.new.filter((id) => !id.startsWith("S100")).length).toBeGreaterThanOrEqual(need);
  });

  it('leave "Noch 10 neue" its ten, also past the limit, and once', () => {
    const all = cards("B", 300);
    const exams: [string, number][] = [["B", 20]];
    const today = plan(all, exams);
    expect(today.new).toHaveLength(30);
    const { extra, freed } = moreNew(today);
    expect(freed).toBe(10);
    expect(after(all, [], exams, extra).new).toHaveLength(40);
    const ids = all.map((c) => c.id);
    expect(after(all, ids.slice(0, 30), exams, extra).new).toHaveLength(10);
    expect(after(all, ids.slice(0, 40), exams, extra).new).toHaveLength(0);
  });

  it('leave "Noch 10 neue" of one deck its ten in the whole collection, whatever other exams take', () => {
    const all = [...cards("A", 300), ...cards("B", 300, 300)];
    const exams: [string, number][] = [
      ["A", 20],
      ["B", 20],
    ];
    const whole = plan(all, exams);
    expect(whole.new).toHaveLength(60);
    const deck = plan(all, exams, {}, { kind: "limitKey", key: "A" });
    const { extra } = moreNew(deck, NO_EXTRA, 10, whole);
    const more = after(all, [], exams, extra).new;
    expect(more.filter((id) => id.startsWith("A"))).toHaveLength(40);
    expect(more).toHaveLength(70);
  });

  it('leave "Noch 10 neue" of one deck its ten in that deck too, tap after tap', () => {
    const all = [...cards("A", 100), ...cards("B", 300, 100)];
    const exams: [string, number][] = [["B", 20]];
    const options = { newPerModule: 100, newTotal: 20 };
    const scoped = (extra: typeof NO_EXTRA, near: [string, number][]) =>
      [{ kind: "deck" as const, deckId: "A" }, { kind: "all" as const }].map((scope) =>
        plan(all, near, options, scope, extra),
      );
    const counts = (extra = NO_EXTRA, near = exams) => scoped(extra, near).map((p) => p.new.length);
    const tap = (extra = NO_EXTRA, near = exams) => {
      const [deck, whole] = scoped(extra, near);
      return moreNew(deck!, extra, 10, whole).extra;
    };
    expect(counts()).toEqual([20, 30]);
    expect(counts(tap())).toEqual([30, 40]);
    expect(counts(tap(tap()))).toEqual([40, 50]);
    expect(counts(tap(NO_EXTRA, []), [])).toEqual([30, 30]);
    // The same once the other module's cards for its exam are learnt: ten more, in the deck and in the whole collection.
    const done = all.filter((c) => c.limitKey === "B").slice(0, 30);
    const later = (scope: StudyScope) =>
      after(
        all,
        done.map((c) => c.id),
        exams,
        tap(),
        options,
        scope,
      ).new.length;
    expect([later({ kind: "deck", deckId: "A" }), later({ kind: "all" })]).toEqual([10, 10]);
  });

  it("count today's: learning some leaves the day's number as it was", () => {
    const all = cards("S100", 300);
    const p = after(
      all,
      all.slice(0, 12).map((c) => c.id),
      [["S100", 20]],
    );
    expect(p.pace.get("S100")).toBe(30);
    expect(p.new).toHaveLength(18);
  });
});

describe("beforeExam", () => {
  it("moves a repeat due on the exam day or later into the three days before it", () => {
    const exam = TODAY + 5;
    const days = Array.from({ length: 40 }, (_, i) => reviewDay(beforeExam(review(9, TODAY, 9), `c${i}`, exam, 4))!);
    expect(new Set(days)).toEqual(new Set([exam - 1, exam - 2, exam - 3]));
  });

  it("leaves a repeat that comes in time, a card of the day before, a learnt card and a learning step", () => {
    const exam = TODAY + 5;
    for (const state of [
      review(3, TODAY, 3),
      review(9, exam - 1, 9),
      review(40, TODAY, 40),
      { ...newCardState(), phase: "learning" as const },
    ])
      expect(beforeExam(state, "c", exam, 4)).toBe(state);
  });
});

describe("a check before an exam", () => {
  it("counts and asks first what will have faded by the exam", () => {
    const all = [...cards("S100", 1), ...cards("B180", 1, 1)];
    const states = new Map([
      ["S1000", review(24, TODAY - 10, 24)],
      ["B1800", review(24, TODAY - 12, 24)],
    ]);
    const input = {
      cards: all,
      scope: { kind: "all" as const },
      states,
      now: NOW,
      dayStartHour: 4,
      desiredRetention: 0.9,
    };
    expect(checkOverview(input).shaky).toBe(0);
    expect(checkRound(input)).toEqual(["B1800", "S1000"]);
    const near = { ...input, exams: new Map([["S100", TODAY + 20]]) };
    expect(checkOverview(near).shaky).toBe(1);
    expect(checkRound(near)).toEqual(["S1000", "B1800"]);
    // Too far ahead to say anything about today.
    expect(checkOverview({ ...input, exams: new Map([["S100", TODAY + 60]]) }).shaky).toBe(0);
  });
});
