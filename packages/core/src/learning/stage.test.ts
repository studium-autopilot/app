import { describe, expect, it } from "vitest";
import { newCardState, type CardState } from "./cardState";
import { learningDay, learningDayStart } from "./day";
import type { Rating } from "./fsrs";
import { DEFAULT_LEARNING_OPTIONS } from "./options";
import { rateCard } from "./scheduler";
import { deckStage, isLearnt, LEARNING_GAP_DAYS, LEARNT_STABILITY, reviewDay, reviewGapDays } from "./stage";

const HOUR = 4;
const START = learningDayStart(20_400, HOUR) + 6 * 3_600_000;
const options = { ...DEFAULT_LEARNING_OPTIONS, fuzz: false };

/**
 * Learns one card as "Lernen" brings it: the learning steps on the first day, then each review on the day `reviewDay` names,
 * rated by `answer`. Returns the days of the reviews and the state after each.
 */
function learn(answer: (review: number) => Rating, reviews: number): { day: number; state: CardState }[] {
  let state = rateCard(newCardState(), 3, { cardId: "kabc123", options, now: START });
  let now = START;
  while (state.phase === "learning") {
    now = Math.max(now + 60_000, state.dueAt);
    state = rateCard(state, 3, { cardId: "kabc123", options, now });
  }
  const out = [{ day: 0, state }];
  for (let i = 0; i < reviews; i++) {
    const day = reviewDay(state);
    if (day === null) break;
    now = learningDayStart(day, HOUR) + 6 * 3_600_000;
    state = rateCard(state, answer(i), { cardId: "kabc123", options, now });
    while (state.phase === "relearning") {
      now = Math.max(now + 60_000, state.dueAt);
      state = rateCard(state, 3, { cardId: "kabc123", options, now });
    }
    out.push({ day: learningDay(now, HOUR) - learningDay(START, HOUR), state });
  }
  return out;
}

describe("the way to learnt", () => {
  it("a card answered Good every time is learnt after two reviews, the second a week after the first", () => {
    const path = learn(() => 3, 5);
    expect(path.map((p) => p.day)).toEqual([0, 2, 9]);
    expect(path.map((p) => isLearnt(p.state))).toEqual([false, false, true]);
    expect(path[2]!.state.stability).toBeGreaterThanOrEqual(LEARNT_STABILITY);
  });

  it("no gap between two reviews of a card not learnt yet is longer than a week", () => {
    // Hard on every review: FSRS's own intervals grow slowly, the gap rule keeps them within a week.
    const path = learn(() => 2, 12);
    for (let i = 1; i < path.length; i++) expect(path[i]!.day - path[i - 1]!.day).toBeLessThanOrEqual(LEARNING_GAP_DAYS);
    expect(isLearnt(path[path.length - 1]!.state)).toBe(true);
  });

  it("a forgotten review sends the card back, and it is learnt again within weeks", () => {
    const path = learn((i) => (i === 0 ? 1 : 3), 10);
    expect(isLearnt(path[1]!.state)).toBe(false);
    const learnt = path.find((p) => isLearnt(p.state));
    expect(learnt?.day).toBeLessThanOrEqual(35);
  });

  it("the gap and the review day follow the FSRS interval up to a week", () => {
    const review = (intervalDays: number, stability: number): CardState => ({ ...newCardState(), phase: "review", stability, intervalDays, dueDay: 100 + intervalDays });
    expect(reviewDay(review(3, 3))).toBe(103);
    expect(reviewGapDays(review(3, 3))).toBe(3);
    expect(reviewDay(review(15, 15))).toBe(107);
    expect(reviewGapDays(review(15, 15))).toBe(7);
    expect(reviewDay(review(40, 40))).toBeNull();
    expect(reviewGapDays(review(40, 40))).toBeNull();
    expect(reviewDay({ ...newCardState(), phase: "relearning", stability: 30 })).toBeNull();
  });
});

describe("deck stage", () => {
  const learnt: CardState = { ...newCardState(), phase: "review", stability: 30, intervalDays: 30, dueDay: 130 };
  const young: CardState = { ...learnt, stability: 5 };
  it("reads the deck's cards", () => {
    expect(deckStage([])).toBe("empty");
    expect(deckStage([undefined, newCardState()])).toBe("new");
    expect(deckStage([learnt, undefined])).toBe("learning");
    expect(deckStage([learnt, young])).toBe("learning");
    expect(deckStage([learnt, learnt])).toBe("learnt");
  });
  it("leaves suspended cards out", () => {
    expect(deckStage([learnt, { ...young, suspended: true }])).toBe("learnt");
    expect(deckStage([{ ...young, suspended: true }])).toBe("empty");
  });
});
