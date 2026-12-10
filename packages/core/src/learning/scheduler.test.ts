import { describe, expect, it } from "vitest";
import { berlinToUtc } from "../time/berlin";
import { toDayNumber } from "../time/isoDate";
import { cardStatus, newCardState, type CardState } from "./cardState";
import { learningDay, learningDayStart } from "./day";
import { fuzzedInterval } from "./fuzz";
import { DEFAULT_LEARNING_OPTIONS, type SchedulingOptions } from "./options";
import { applyCardAction, hardDelayMinutes, previewRatings, rateCard } from "./scheduler";

const MIN = 60_000;
const DAY = 86_400_000;
const T0 = Date.UTC(2026, 9, 17, 9, 0, 0); // Sat 17.10.2026, 11:00 Berlin
const base: SchedulingOptions = DEFAULT_LEARNING_OPTIONS;
const opts = (o: Partial<SchedulingOptions> = {}): SchedulingOptions => ({ ...base, ...o });
const ctx = (now: number, o: Partial<SchedulingOptions> = {}, cardId = "k1") => ({ cardId, options: opts(o), now });
const today = learningDay(T0, 4);
const reviewCard = (o: Partial<CardState>): CardState => ({ ...newCardState(), phase: "review", ...o });

describe("learning steps as in Anki", () => {
  it("1 min, 5.5 min, 10 min, then review", () => {
    const [again, hard, good, easy] = previewRatings(newCardState(), ctx(T0, { fuzz: false }));
    expect([again.phase, again.dueAt - T0]).toEqual(["learning", MIN]);
    expect(hard.dueAt - T0).toBe(5.5 * MIN);
    expect([good.phase, good.step, good.dueAt - T0]).toEqual(["learning", 1, 10 * MIN]);
    expect([easy.phase, easy.intervalDays]).toEqual(["review", 8]);
    const second = rateCard(newCardState(), 3, ctx(T0, { fuzz: false }));
    const graduated = rateCard(second, 3, ctx(T0 + 10 * MIN, { fuzz: false }));
    expect([graduated.phase, graduated.intervalDays, graduated.dueDay, graduated.reps]).toEqual(["review", 2, today + 2, 2]);
    expect(graduated.dueAt).toBe(learningDayStart(today + 2, 4));
    const inStep2 = previewRatings(second, ctx(T0 + 10 * MIN, { fuzz: false }));
    expect(inStep2[1].dueAt - (T0 + 10 * MIN)).toBe(10 * MIN);
    expect(inStep2[0].step).toBe(0);
  });

  it("one step: Hard 1.5 times, Good graduates; no steps: straight to review with Hard <= Good < Easy", () => {
    const one = previewRatings(newCardState(), ctx(T0, { fuzz: false, learningSteps: [10] }));
    expect(one[1].dueAt - T0).toBe(15 * MIN);
    expect(one[2].phase).toBe("review");
    const none = previewRatings(newCardState(), ctx(T0, { fuzz: false, learningSteps: [] }));
    expect(none.every((s) => s.phase === "review")).toBe(true);
    expect(none[1].intervalDays).toBeLessThanOrEqual(none[2].intervalDays);
    expect(none[2].intervalDays).toBeLessThan(none[3].intervalDays);
  });

  it("a step of a day or more is due at the start of that learning day", () => {
    const later = rateCard(newCardState(), 3, ctx(T0, { learningSteps: [10, 1440] }));
    expect([later.phase, later.step]).toEqual(["learning", 1]);
    expect(later.dueAt).toBe(learningDayStart(today + 1, 4));
  });

  it("marks the card introduced today on its first rating", () => {
    expect(rateCard(newCardState(), 3, ctx(T0)).introducedDay).toBe(today);
  });
});

describe("reviews", () => {
  const card = reviewCard({ stability: 12, difficulty: 6, lastReviewAt: T0 - 12 * DAY, intervalDays: 12, dueDay: today, reps: 5 });

  it("Hard < Good < Easy; Again goes to relearning and counts a lapse", () => {
    const [again, hard, good, easy] = previewRatings(card, ctx(T0));
    expect(hard.intervalDays).toBeLessThan(good.intervalDays);
    expect(good.intervalDays).toBeLessThan(easy.intervalDays);
    expect(good.intervalDays).toBeGreaterThan(12);
    expect([again.phase, again.lapses, again.dueAt - T0]).toEqual(["relearning", 1, 10 * MIN]);
    const back = rateCard(again, 3, ctx(T0 + 10 * MIN));
    expect(back.phase).toBe("review");
    expect(back.intervalDays).toBeGreaterThanOrEqual(1);
    expect(back.intervalDays).toBeLessThan(12);
  });

  it("is reproducible, and fuzz spreads cards over several days within the range", () => {
    const c = reviewCard({ stability: 40, difficulty: 5, lastReviewAt: T0 - 40 * DAY, reps: 7 });
    expect(rateCard(c, 3, ctx(T0, {}, "abc"))).toEqual(rateCard(c, 3, ctx(T0, {}, "abc")));
    const plain = rateCard(c, 3, ctx(T0, { fuzz: false })).intervalDays;
    const spread = new Set<number>();
    for (let i = 0; i < 200; i++) spread.add(rateCard(c, 3, ctx(T0, {}, `card${i}`)).intervalDays);
    expect(spread.size).toBeGreaterThan(3);
    const delta = 1 + 0.15 * 4.5 + 0.1 * 13 + 0.05 * (plain - 20);
    for (const days of spread) expect(Math.abs(days - plain)).toBeLessThanOrEqual(Math.ceil(delta) + 1);
  });

  it("never fuzzes a longer interval down to the time since the last review (late review)", () => {
    for (let f = 0; f < 1; f += 0.01) expect(fuzzedInterval(31.2, 1, 36500, 30, f)).toBeGreaterThanOrEqual(31);
    expect(fuzzedInterval(2, 1, 100, 0, 0.99)).toBe(2);
    for (const f of [0, 0.5, 0.999]) expect(fuzzedInterval(500, 1, 100, 0, f)).toBeLessThanOrEqual(100);
    expect(fuzzedInterval(500, 1, 100, 0, null)).toBe(100);
  });

  it("a higher desired retention gives shorter intervals", () => {
    const c = reviewCard({ stability: 30, difficulty: 5, lastReviewAt: T0 - 30 * DAY, intervalDays: 30, reps: 4 });
    const days = (r: number) => rateCard(c, 3, ctx(T0, { fuzz: false, desiredRetention: r })).intervalDays;
    expect(days(0.95)).toBeLessThan(days(0.9));
    expect(days(0.9)).toBeLessThan(days(0.8));
  });

  it("marks a leech at the 8th lapse, then every 4 more, and never suspends it", () => {
    let c = reviewCard({ stability: 5, difficulty: 8, lastReviewAt: T0 - 5 * DAY, reps: 3, lapses: 6 });
    c = rateCard(c, 1, ctx(T0));
    expect([c.lapses, c.leech]).toEqual([7, false]);
    c = rateCard({ ...c, phase: "review", lastReviewAt: T0 - DAY }, 1, ctx(T0 + DAY));
    expect([c.lapses, c.leech, c.suspended]).toEqual([8, true, false]);
    expect(applyCardAction(c, "unsuspend", T0, 4)).toMatchObject({ leech: false, suspended: false });
  });
});

describe("card actions and status", () => {
  it("suspends, resets and buries until the next learning day", () => {
    const c = rateCard(newCardState(), 4, ctx(T0));
    expect(applyCardAction(c, "suspend", T0, 4).suspended).toBe(true);
    expect(applyCardAction(c, "reset", T0, 4)).toEqual(newCardState());
    expect(applyCardAction(c, "bury", T0, 4).buriedDay).toBe(today);
  });

  it("tells what a card is today", () => {
    const review = rateCard(newCardState(), 4, ctx(T0));
    expect(cardStatus(undefined, today, false)).toBe("new");
    expect(cardStatus(review, today, true)).toBe("paused");
    expect(cardStatus(review, today, false)).toBe("scheduled");
    expect(cardStatus(review, review.dueDay, false)).toBe("due");
    expect(cardStatus(rateCard(newCardState(), 1, ctx(T0)), today, false)).toBe("learning");
    expect(cardStatus(applyCardAction(review, "suspend", T0, 4), today, false)).toBe("suspended");
    expect(cardStatus(applyCardAction(review, "bury", T0, 4), today, false)).toBe("buried");
  });
});

describe("steps", () => {
  it("delays Hard in the first step by the mean of two steps, or 1.5 times a single one", () => {
    expect(hardDelayMinutes([1, 10], 0)).toBe(5.5);
    expect(hardDelayMinutes([1, 10], 1)).toBe(10);
    expect(hardDelayMinutes([10], 0)).toBe(15);
    expect(hardDelayMinutes([1440], 0)).toBe(2160);
    expect(hardDelayMinutes([], 0)).toBeNull();
  });
});

describe("learning days in Berlin time", () => {
  it("start at 4:00, also across both DST changes", () => {
    const at = (date: string, minute: number) => berlinToUtc(date, minute);
    expect(learningDay(at("2026-10-18", 239), 4) + 1).toBe(learningDay(at("2026-10-18", 240), 4));
    expect(learningDay(at("2026-10-18", 239), 4)).toBe(toDayNumber("2026-10-17"));
    // Autumn: 25.10.2026, 03:30 after the clocks went back is still the 24th's learning day
    expect(learningDay(Date.UTC(2026, 9, 25, 2, 30), 4)).toBe(toDayNumber("2026-10-24"));
    expect(learningDayStart(toDayNumber("2026-10-25"), 4)).toBe(Date.UTC(2026, 9, 25, 3, 0));
    expect(learningDayStart(toDayNumber("2026-03-29"), 4)).toBe(Date.UTC(2026, 2, 29, 2, 0));
    expect(learningDay(at("2026-10-26", 720), 4) - learningDay(at("2026-10-24", 720), 4)).toBe(2);
    // UTC 23:30 is already the next Berlin day; with a day start at 0 it counts for that day
    expect(learningDay(Date.UTC(2026, 10, 9, 23, 30), 0)).toBe(toDayNumber("2026-11-10"));
  });

  it("schedules a one-day review across the autumn DST change to the next learning day's start", () => {
    const evening = at("2026-10-24", 22 * 60);
    const card = reviewCard({ stability: 0.8, difficulty: 7, lastReviewAt: evening - DAY, reps: 3 });
    const next = rateCard(card, 2, { cardId: "k", options: opts({ fuzz: false, maximumInterval: 1 }), now: evening });
    expect(next.intervalDays).toBe(1);
    expect(next.dueAt).toBe(Date.UTC(2026, 9, 25, 3, 0));
    function at(date: string, minute: number) {
      return berlinToUtc(date, minute);
    }
  });
});
