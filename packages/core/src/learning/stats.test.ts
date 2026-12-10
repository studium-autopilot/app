import { describe, expect, it } from "vitest";
import { newCardState, type CardState } from "./cardState";
import type { Rating } from "./fsrs";
import type { ReviewEntry } from "./replay";
import { collectionStats, HISTORY_DAYS } from "./stats";

const TODAY = 20_400;
let seq = 0;
const review = (cardId: string, day: number, rating: Rating, over: Partial<ReviewEntry> = {}): ReviewEntry => ({
  eventId: `d:${++seq}`,
  cardId,
  t: day * 86_400_000,
  day,
  rating,
  phaseBefore: "review",
  intervalBefore: 3,
  intervalAfter: 7,
  durationMs: 8_000,
  ...over,
});
const stats = (reviews: ReviewEntry[], ids = ["a", "b"]) => collectionStats(ids.map((id) => ({ id, paused: false })), new Map(), reviews, TODAY, 4);

describe("collectionStats history", () => {
  it("counts each learning day's ratings, right answers, new cards and time, only for the cards asked for", () => {
    const s = stats([
      review("a", TODAY, 3, { phaseBefore: "new" }),
      review("a", TODAY, 1),
      review("b", TODAY - 2, 4, { durationMs: 2_000 }),
      review("x", TODAY, 3),
      review("a", TODAY - HISTORY_DAYS, 3),
    ]);
    expect(s.history).toHaveLength(HISTORY_DAYS);
    expect(s.today).toEqual({ reviews: 2, correct: 1, newCards: 1, ms: 16_000 });
    expect(s.history[HISTORY_DAYS - 3]).toEqual({ reviews: 1, correct: 1, newCards: 0, ms: 2_000 });
    expect(s.history.reduce((n, d) => n + d.reviews, 0)).toBe(3);
  });

  it("counts the days in a row with ratings; a today without ratings yet doesn't end the row", () => {
    const days = (...ago: number[]) => ago.map((n) => review("a", TODAY - n, 3));
    expect(stats(days(0, 1, 2, 4)).streak).toBe(3);
    expect(stats(days(1, 2)).streak).toBe(2);
    expect(stats(days(2, 3)).streak).toBe(0);
    expect(stats([]).streak).toBe(0);
  });
});

describe("collectionStats inventory and forecast", () => {
  const reviewCard = (stability: number, intervalDays: number, lastDay: number): CardState => ({
    ...newCardState(),
    phase: "review",
    stability,
    intervalDays,
    dueDay: lastDay + intervalDays,
  });
  it("counts learnt cards as mature and leaves them out of the forecast; the others count on the day Lernen brings them", () => {
    const states = new Map<string, CardState>([
      ["learnt", reviewCard(30, 30, TODAY - 40)],
      ["young", reviewCard(11, 11, TODAY - 2)],
    ]);
    const s = collectionStats([{ id: "learnt", paused: false }, { id: "young", paused: false }], states, [], TODAY, 4);
    expect(s.inventory).toMatchObject({ young: 1, mature: 1 });
    expect(s.forecast.reduce((n, d) => n + d, 0)).toBe(1);
    expect(s.forecast[5]).toBe(1);
  });
});
