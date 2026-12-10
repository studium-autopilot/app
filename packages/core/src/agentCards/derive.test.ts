import { describe, expect, it } from "vitest";
import { learningDayStart } from "../learning/day";
import { FSRS6_DEFAULT_WEIGHTS, forgettingCurve } from "../learning/fsrs";
import { berlinToUtc } from "../time/berlin";
import { toDayNumber } from "../time/isoDate";
import { deriveAgentCard } from "./derive";
import { HOUR, NOW, TODAY } from "./testing";
import type { AgentCardStats } from "./types";

const stats = (extra: Partial<AgentCardStats>): AgentCardStats => ({
  phase: "review",
  step: 0,
  dueDay: TODAY + 3,
  dueAt: null,
  intervalDays: 5,
  stability: 10,
  difficulty: 5,
  lastReviewAt: learningDayStart(TODAY - 10, 4) + HOUR,
  reps: 3,
  lapses: 0,
  suspended: false,
  leech: false,
  buriedDay: null,
  introducedDay: TODAY - 40,
  lastRating: 3,
  again: 0,
  ...extra,
});

describe("deriveAgentCard", () => {
  it("works out a review card's status, due date and recall chance (0.9 after its stability in days)", () => {
    const now = deriveAgentCard(stats({}), false, NOW, 4);
    expect(now).toMatchObject({ status: "scheduled", due: "2026-11-26" });
    expect(now.recall).toBeCloseTo(0.9, 6);
    expect(deriveAgentCard(stats({ dueDay: TODAY - 1 }), false, NOW, 4).status).toBe("due");
  });

  it("dates a card not learnt yet at most a week after its last rating, as the app's deck page does", () => {
    // Rated 5 days ago with an FSRS interval of 20 days: the app brings it back in 2 days, not in 15.
    expect(deriveAgentCard(stats({ stability: 15, intervalDays: 20, dueDay: TODAY + 15 }), false, NOW, 4)).toMatchObject({ status: "scheduled", due: "2026-11-25" });
    // Rated 10 days ago with the same interval: due since 3 days, though its FSRS due day is 10 days off.
    expect(deriveAgentCard(stats({ stability: 15, intervalDays: 20, dueDay: TODAY + 10 }), false, NOW, 4)).toMatchObject({ status: "due", due: "2026-11-20" });
  });

  it("calls a learnt card scheduled without a date, whatever its FSRS due day: it comes back only in a check", () => {
    for (const dueDay of [TODAY - 5, TODAY, TODAY + 20]) {
      const now = deriveAgentCard(stats({ stability: 30, intervalDays: 30, dueDay }), false, NOW, 4);
      expect(now, `due day ${dueDay - TODAY}`).toMatchObject({ status: "scheduled", due: null });
      expect(now.recall).toBeGreaterThan(0);
    }
    expect(deriveAgentCard(stats({ stability: 30, intervalDays: 30, dueDay: TODAY - 5 }), true, NOW, 4)).toMatchObject({ status: "paused", due: null });
  });

  it("dates a learning step by its learning day and gives it no recall chance", () => {
    const step = stats({ phase: "learning", step: 1, dueDay: null, dueAt: learningDayStart(TODAY + 1, 4) - HOUR });
    expect(deriveAgentCard(step, false, NOW, 4)).toEqual({ status: "learning", due: "2026-11-23", recall: null });
  });

  it("gives a new card no date and no recall chance", () => {
    const fresh = stats({ phase: "new", dueDay: null, lastReviewAt: null, stability: 0, reps: 0, lastRating: null, introducedDay: null });
    expect(deriveAgentCard(fresh, false, NOW, 4)).toEqual({ status: "new", due: null, recall: null });
  });

  it("puts a paused deck, suspension and burying before the schedule", () => {
    expect(deriveAgentCard(stats({}), true, NOW, 4).status).toBe("paused");
    expect(deriveAgentCard(stats({ suspended: true }), false, NOW, 4).status).toBe("suspended");
    expect(deriveAgentCard(stats({ buriedDay: TODAY }), false, NOW, 4).status).toBe("buried");
    expect(deriveAgentCard(stats({ buriedDay: TODAY - 1 }), false, NOW, 4).status).toBe("scheduled");
  });

  it("counts recall in learning days with the index's day start, across a clock change too", () => {
    const rated = berlinToUtc("2026-03-28", 5 * 60);
    const asked = berlinToUtc("2026-03-29", 4 * 60 + 30);
    const card = stats({ lastReviewAt: rated, stability: 3, dueDay: toDayNumber("2026-03-31") });
    expect(deriveAgentCard(card, false, asked, 4).recall).toBe(forgettingCurve(FSRS6_DEFAULT_WEIGHTS, 1, 3));
    // With the day starting at 5, 04:30 still belongs to 28 March: same learning day as the rating.
    expect(deriveAgentCard(card, false, asked, 5).recall).toBe(1);
  });
});
