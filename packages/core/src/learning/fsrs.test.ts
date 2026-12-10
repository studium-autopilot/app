// Golden tests against ts-fsrs's FSRS-6 model (ts-fsrs 6 defaults to FSRS-7; we compare FSRS-6 explicitly). Bit-for-bit
// equality is the point: switching to the library later must not reschedule anyone.
import { createEmptyCard, fsrs, generatorParameters, getFuzzRange, type Card, type Grade } from "ts-fsrs";
import { FSRS6Algorithm, FSRS6_DEFAULT_WEIGHTS as TS_WEIGHTS, FSRS6_MODEL_BOUNDS } from "ts-fsrs/models/fsrs-6";
import { describe, expect, it } from "vitest";
import { seededUnit } from "../hash";
import { newCardState, type CardState } from "./cardState";
import { FSRS6_DEFAULT_WEIGHTS as W, forgettingCurve, intervalForRetention, nextMemoryState, type Rating } from "./fsrs";
import { fuzzRange, fuzzedInterval } from "./fuzz";
import { DEFAULT_LEARNING_OPTIONS } from "./options";
import { rateCard } from "./scheduler";

const reference = new FSRS6Algorithm([...TS_WEIGHTS], true, FSRS6_MODEL_BOUNDS);
const DIFFICULTIES = Array.from({ length: 19 }, (_, i) => 1 + i * 0.5);
const STABILITIES = [0.001, 0.01, 0.1, 0.5, 1, 2.3065, 5, 10, 30, 100, 365, 1000, 10000, 36500];
const ELAPSED = [0, 1, 2, 3, 5, 10, 30, 100, 365, 1000];
const RETENTIONS = [0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 0.97, 0.99];

describe("FSRS-6 against ts-fsrs", () => {
  it("uses the same 21 default parameters", () => {
    expect([...W]).toEqual([...TS_WEIGHTS]);
  });

  it("gives bit-identical memory states on a grid of 10,640 points and for new cards", () => {
    let points = 0;
    const mismatches: string[] = [];
    for (const d of DIFFICULTIES)
      for (const s of STABILITIES)
        for (const t of ELAPSED)
          for (const g of [1, 2, 3, 4] as const) {
            points++;
            const ours = nextMemoryState(W, { difficulty: d, stability: s }, t, g);
            const theirs = reference.next_state({ difficulty: d, stability: s }, t, g);
            if (ours.difficulty !== theirs.difficulty || ours.stability !== theirs.stability) mismatches.push(`${d} ${s} ${t} ${g}`);
          }
    for (const g of [1, 2, 3, 4] as const) {
      expect(nextMemoryState(W, null, 0, g)).toEqual(reference.next_state(null, 0, g));
    }
    expect(points).toBe(10640);
    expect(mismatches).toEqual([]);
  });

  it("has the same forgetting curve and base intervals", () => {
    for (const s of STABILITIES)
      for (const t of ELAPSED) expect(forgettingCurve(W, t, s)).toBe(reference.forgetting_curve(t, s));
    for (const s of STABILITIES)
      for (const r of RETENTIONS) {
        const ours = fuzzedInterval(intervalForRetention(W, s, r), 1, 36500, 0, null);
        expect(ours).toBe(Math.min(reference.next_interval(s, r), 36500));
      }
  });

  it("has the same fuzz range, including the floor at elapsed + 1", () => {
    for (let interval = 0; interval < 400; interval += 0.37)
      for (const elapsed of [0, 1, 5, 20, 100])
        for (const maximum of [36500, 100, 10]) {
          const theirs = getFuzzRange(interval, elapsed, maximum);
          expect(fuzzRange(interval, elapsed, maximum)).toEqual({ min: theirs.minInterval, max: theirs.maxInterval });
        }
  });

  it("schedules 400 simulated cards like ts-fsrs's FSRS-6 scheduler (no steps, no fuzz)", () => {
    const options = { ...DEFAULT_LEARNING_OPTIONS, learningSteps: [], relearningSteps: [], fuzz: false };
    const scheduler = fsrs(generatorParameters({ enable_fuzz: false, enable_short_term: true, learning_steps: [], relearning_steps: [] }));
    let reviews = 0;
    for (let c = 0; c < 400; c++) {
      let day = 20_000 + (c % 7);
      let ours: CardState = newCardState();
      let theirs: Card = createEmptyCard(new Date(day * 86_400_000));
      for (let n = 0; n < 12; n++) {
        const roll = seededUnit(`r${c}:${n}`);
        const rating = (roll < 0.1 ? 1 : roll < 0.25 ? 2 : roll < 0.9 ? 3 : 4) as Rating;
        const now = day * 86_400_000 + 12 * 3_600_000; // 12:00 UTC: the Berlin day equals the UTC day ts-fsrs counts
        ours = rateCard(ours, rating, { cardId: `c${c}`, options, now });
        theirs = scheduler.next(theirs, new Date(now), rating as Grade).card;
        reviews++;
        expect([ours.intervalDays, ours.stability, ours.difficulty]).toEqual([theirs.scheduled_days, theirs.stability, theirs.difficulty]);
        const gap = Math.floor(seededUnit(`g${c}:${n}`) * (ours.intervalDays * 2 + 1));
        day += gap;
      }
    }
    expect(reviews).toBe(4800);
  });
});

describe("FSRS-6 model", () => {
  it("knows the forgetting curve: 90 % after s days, 100 % at once", () => {
    expect(forgettingCurve(W, 10, 10)).toBeCloseTo(0.9, 6);
    expect(forgettingCurve(W, 0, 5)).toBe(1);
    expect(forgettingCurve(W, 30, 10)).toBeLessThan(forgettingCurve(W, 20, 10));
    expect(intervalForRetention(W, 10, 0.9)).toBeCloseTo(10, 6);
    expect(intervalForRetention(W, 10, 0.8)).toBeGreaterThan(10);
    expect(intervalForRetention(W, 10, 0.95)).toBeLessThan(10);
  });

  it("computes start values and a review by hand", () => {
    const good = nextMemoryState(W, null, 0, 3);
    expect(good.stability).toBe(2.3065);
    expect(good.difficulty).toBeCloseTo(6.4133 - Math.exp(2 * 0.8334) + 1, 6);
    expect(nextMemoryState(W, null, 0, 1).stability).toBe(0.212);
    // d = 5, s = 10, after 10 days (R = 0.9) Good: s' = 10 · (1 + e^1.8722 · 6 · 10^-0.1666 · (e^0.0796 − 1)) ≈ 32.03
    const after = nextMemoryState(W, { difficulty: 5, stability: 10 }, 10, 3);
    expect(after.stability).toBeCloseTo(32.03, 1);
    const forgotten = nextMemoryState(W, { difficulty: 5, stability: 10 }, 10, 1);
    expect(forgotten.stability).toBeLessThan(10);
    expect(forgotten.difficulty).toBeGreaterThan(5);
    expect(nextMemoryState(W, { difficulty: 5, stability: 2 }, 0, 3).stability).toBeGreaterThanOrEqual(2);
    expect(nextMemoryState(W, { difficulty: 5, stability: 2 }, 0, 1).stability).toBeLessThan(2);
  });

  it("has no 0.1 floor on the initial stability", () => {
    const w = [...W];
    w[0] = 0.05;
    expect(nextMemoryState(w, null, 0, 1).stability).toBe(0.05);
  });
});
