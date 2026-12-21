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
const T0 = Date.UTC(2026, 9, 17, 9, 0, 0);
const opts = (o: Partial<SchedulingOptions> = {}): SchedulingOptions => ({ ...DEFAULT_LEARNING_OPTIONS, ...o });
const ctx = (now: number, o: Partial<SchedulingOptions> = {}, cardId = "k1") => ({ cardId, options: opts(o), now });
const today = learningDay(T0, 4);
const reviewCard = (o: Partial<CardState>): CardState => ({ ...newCardState(), phase: "review", ...o });

describe("scheduler", () => {
  it("runs Anki learning steps, graduates on Good, and computes Hard delays", () => {
    const [again, hard, good, easy] = previewRatings(newCardState(), ctx(T0, { fuzz: false }));
    expect([again.phase, again.dueAt - T0, hard.dueAt - T0]).toEqual(["learning", MIN, 5.5 * MIN]);
    expect([good.phase, good.step, good.dueAt - T0, easy.phase, easy.intervalDays]).toEqual([
      "learning",
      1,
      10 * MIN,
      "review",
      8,
    ]);
    const second = rateCard(newCardState(), 3, ctx(T0, { fuzz: false }));
    const graduated = rateCard(second, 3, ctx(T0 + 10 * MIN, { fuzz: false }));
    expect([graduated.phase, graduated.intervalDays, graduated.dueDay, graduated.reps]).toEqual([
      "review",
      2,
      today + 2,
      2,
    ]);
    expect(graduated.dueAt).toBe(learningDayStart(today + 2, 4));
    expect([hardDelayMinutes([1, 10], 0), hardDelayMinutes([10], 0), hardDelayMinutes([], 0)]).toEqual([5.5, 15, null]);
  });

  it("orders Hard < Good < Easy on review, lapses to relearning, respects retention, fuzz floor, and leech at 8th lapse", () => {
    const card = reviewCard({
      stability: 12,
      difficulty: 6,
      lastReviewAt: T0 - 12 * DAY,
      intervalDays: 12,
      dueDay: today,
      reps: 5,
    });
    const [again, hard, good, easy] = previewRatings(card, ctx(T0));
    expect(hard.intervalDays).toBeLessThan(good.intervalDays);
    expect(good.intervalDays).toBeLessThan(easy.intervalDays);
    expect([again.phase, again.lapses]).toEqual(["relearning", 1]);
    expect(fuzzedInterval(31.2, 1, 36500, 30, 0)).toBeGreaterThanOrEqual(31);
    const higher = rateCard(card, 3, ctx(T0, { fuzz: false, desiredRetention: 0.95 })).intervalDays;
    expect(higher).toBeLessThan(rateCard(card, 3, ctx(T0, { fuzz: false, desiredRetention: 0.8 })).intervalDays);
    const eighth = rateCard(
      reviewCard({ stability: 5, difficulty: 8, lastReviewAt: T0 - 5 * DAY, reps: 3, lapses: 7 }),
      1,
      ctx(T0),
    );
    expect([eighth.lapses, eighth.leech, eighth.suspended]).toEqual([8, true, false]);
    expect(applyCardAction(eighth, "unsuspend", T0, 4)).toMatchObject({ leech: false, suspended: false });
  });

  it("handles suspend, reset, bury and cardStatus", () => {
    const c = rateCard(newCardState(), 4, ctx(T0));
    expect(applyCardAction(c, "reset", T0, 4)).toEqual(newCardState());
    expect(cardStatus(applyCardAction(c, "suspend", T0, 4), today, false)).toBe("suspended");
    expect(cardStatus(applyCardAction(c, "bury", T0, 4), today, false)).toBe("buried");
    expect(cardStatus(c, c.dueDay, false)).toBe("due");
  });

  it("aligns Berlin learning days at 4:00 across both DST transitions", () => {
    expect(learningDay(berlinToUtc("2026-10-18", 239), 4)).toBe(toDayNumber("2026-10-17"));
    expect(learningDay(berlinToUtc("2026-10-18", 240), 4)).toBe(toDayNumber("2026-10-18"));
    expect(learningDay(Date.UTC(2026, 9, 25, 2, 30), 4)).toBe(toDayNumber("2026-10-24"));
    expect(learningDayStart(toDayNumber("2026-10-25"), 4)).toBe(Date.UTC(2026, 9, 25, 3, 0));
    expect(learningDayStart(toDayNumber("2026-03-29"), 4)).toBe(Date.UTC(2026, 2, 29, 2, 0));
    const evening = berlinToUtc("2026-10-24", 22 * 60);
    const next = rateCard(
      reviewCard({ stability: 0.8, difficulty: 7, lastReviewAt: evening - DAY, reps: 3 }),
      2,
      ctx(evening, { fuzz: false, maximumInterval: 1 }),
    );
    expect(next.dueAt).toBe(Date.UTC(2026, 9, 25, 3, 0));
  });
});
