import { describe, expect, it } from "vitest";
import { berlinToUtc } from "../time/berlin";
import { toDayNumber } from "../time/isoDate";
import { newCardState, type CardState } from "./cardState";
import { learningDayStart } from "./day";
import { FSRS6_DEFAULT_WEIGHTS, forgettingCurve } from "./fsrs";
import { recallChance } from "./recall";

const HOUR = 3_600_000;
const DAY = toDayNumber("2026-11-02");

const reviewCard = (stability: number, lastReviewAt: number, extra: Partial<CardState> = {}): CardState => ({
  ...newCardState(),
  phase: "review",
  stability,
  difficulty: 5,
  intervalDays: Math.round(stability),
  lastReviewAt,
  reps: 3,
  ...extra,
});

describe("recallChance", () => {
  it("is 0.9 when the learning days since the last rating equal the stability (FSRS-6's definition of stability)", () => {
    const card = reviewCard(10, learningDayStart(DAY, 4) + 5 * HOUR);
    expect(recallChance(card, learningDayStart(DAY + 10, 4) + 2 * HOUR, 4)).toBeCloseTo(0.9, 6);
  });

  it("falls below 0.9 later and is 1 on the day of the rating", () => {
    const card = reviewCard(10, learningDayStart(DAY, 4) + 5 * HOUR);
    expect(recallChance(card, learningDayStart(DAY + 30, 4), 4)).toBeLessThan(0.85);
    expect(recallChance(card, learningDayStart(DAY, 4) + 20 * HOUR, 4)).toBe(1);
  });

  it("counts learning days, not 24-hour spans: across the switch to summer time 22.5 hours are one learning day", () => {
    // Rated on 28 March 2026 at 05:00 (CET); asked on 29 March at 04:30 (CEST), after the clocks went forward: 22.5 hours later.
    const rated = berlinToUtc("2026-03-28", 5 * 60);
    const asked = berlinToUtc("2026-03-29", 4 * 60 + 30);
    expect(asked - rated).toBe(22.5 * HOUR);
    const card = reviewCard(3, rated);
    expect(recallChance(card, asked, 4)).toBe(forgettingCurve(FSRS6_DEFAULT_WEIGHTS, 1, 3));
    expect(recallChance(card, asked, 4)).toBeLessThan(1);
  });

  it("is the scheduler's value: the forgetting curve over the elapsed learning days and the card's stability", () => {
    const card = reviewCard(4.2, learningDayStart(DAY, 4) + HOUR);
    expect(recallChance(card, learningDayStart(DAY + 7, 4) + HOUR, 4)).toBe(forgettingCurve(FSRS6_DEFAULT_WEIGHTS, 7, 4.2));
  });

  it("is null for new cards and for cards in learning or relearning steps", () => {
    const at = learningDayStart(DAY, 4) + HOUR;
    expect(recallChance(newCardState(), at + 10 * 24 * HOUR, 4)).toBeNull();
    expect(recallChance(reviewCard(2, at, { phase: "learning", step: 1 }), at + 3 * 24 * HOUR, 4)).toBeNull();
    expect(recallChance(reviewCard(2, at, { phase: "relearning", lapses: 1 }), at + 3 * 24 * HOUR, 4)).toBeNull();
  });
});
