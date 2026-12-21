import { createEmptyCard, fsrs, generatorParameters, getFuzzRange, type Card, type Grade } from "ts-fsrs";
import { FSRS6Algorithm, FSRS6_DEFAULT_WEIGHTS as TS_WEIGHTS, FSRS6_MODEL_BOUNDS } from "ts-fsrs/models/fsrs-6";
import { describe, expect, it } from "vitest";
import { newCardState, type CardState } from "./cardState";
import {
  FSRS6_DEFAULT_WEIGHTS as W,
  forgettingCurve,
  intervalForRetention,
  nextMemoryState,
  type Rating,
} from "./fsrs";
import { fuzzRange, fuzzedInterval } from "./fuzz";
import { DEFAULT_LEARNING_OPTIONS } from "./options";
import { rateCard } from "./scheduler";

const reference = new FSRS6Algorithm([...TS_WEIGHTS], true, FSRS6_MODEL_BOUNDS);

describe("FSRS-6 against ts-fsrs", () => {
  it("matches default weights, memory states, forgetting curve, base intervals and fuzz range", () => {
    expect([...W]).toEqual([...TS_WEIGHTS]);
    for (const g of [1, 2, 3, 4] as const)
      expect(nextMemoryState(W, null, 0, g)).toEqual(reference.next_state(null, 0, g));
    for (const d of [1, 5, 10])
      for (const s of [0.1, 2.3065, 10, 365])
        for (const t of [0, 1, 10, 100])
          for (const g of [1, 2, 3, 4] as const) {
            expect(nextMemoryState(W, { difficulty: d, stability: s }, t, g)).toEqual(
              reference.next_state({ difficulty: d, stability: s }, t, g),
            );
          }
    for (const s of [1, 10, 100]) {
      expect(forgettingCurve(W, 10, s)).toBe(reference.forgetting_curve(10, s));
      expect(fuzzedInterval(intervalForRetention(W, s, 0.9), 1, 36500, 0, null)).toBe(
        Math.min(reference.next_interval(s, 0.9), 36500),
      );
    }
    for (const interval of [2, 10, 31.2, 200]) {
      const theirs = getFuzzRange(interval, 5, 36500);
      expect(fuzzRange(interval, 5, 36500)).toEqual({ min: theirs.minInterval, max: theirs.maxInterval });
    }
  });

  it("matches ts-fsrs scheduler over a multi-review sequence (no steps, no fuzz)", () => {
    const options = { ...DEFAULT_LEARNING_OPTIONS, learningSteps: [], relearningSteps: [], fuzz: false };
    const scheduler = fsrs(
      generatorParameters({ enable_fuzz: false, enable_short_term: true, learning_steps: [], relearning_steps: [] }),
    );
    let day = 20_000;
    let ours: CardState = newCardState();
    let theirs: Card = createEmptyCard(new Date(day * 86_400_000));
    for (const rating of [3, 3, 2, 4, 1, 3, 3] as Rating[]) {
      const now = day * 86_400_000 + 12 * 3_600_000;
      ours = rateCard(ours, rating, { cardId: "c0", options, now });
      theirs = scheduler.next(theirs, new Date(now), rating as Grade).card;
      expect([ours.intervalDays, ours.stability, ours.difficulty]).toEqual([
        theirs.scheduled_days,
        theirs.stability,
        theirs.difficulty,
      ]);
      day += Math.max(1, ours.intervalDays);
    }
  });

  it("satisfies forgetting curve invariants and has no 0.1 floor on initial stability", () => {
    expect(forgettingCurve(W, 10, 10)).toBeCloseTo(0.9, 6);
    expect(forgettingCurve(W, 0, 5)).toBe(1);
    expect(intervalForRetention(W, 10, 0.9)).toBeCloseTo(10, 6);
    const w = [...W];
    w[0] = 0.05;
    expect(nextMemoryState(w, null, 0, 1).stability).toBe(0.05);
  });
});
