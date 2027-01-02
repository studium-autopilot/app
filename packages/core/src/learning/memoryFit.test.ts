import { describe, expect, it } from "vitest";
import { newCardState, type CardState } from "./cardState";
import { learningDayStart } from "./day";
import {
  FSRS6_DEFAULT_WEIGHTS as DEFAULTS,
  forgettingCurve,
  nextMemoryState,
  type MemoryState,
  type Rating,
} from "./fsrs";
import { fitMemory, fittedState, fittedWeights, memoryOf, NO_FIT, type MemoryFit } from "./memoryFit";
import { DEFAULT_LEARNING_OPTIONS as OPTIONS } from "./options";
import { applyCardEvent, type ReviewEntry } from "./replay";

const START = 20_600;
const HOUR = 3_600_000;
const hourAt = () => OPTIONS.dayStartHour;

/** Numbers between 0 and 1, the same on every run (mulberry32). */
function numbers(seed: number): () => number {
  let at = seed;
  return () => {
    at = (at + 0x6d2b79f5) | 0;
    let mixed = Math.imul(at ^ (at >>> 15), 1 | at);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 0x1_0000_0000;
  };
}

/**
 * A student learning ten new cards a day of an easy and a hard module. Their memory follows FSRS with first stabilities `strength`
 * times the defaults (the hard module's half of that); `fitted`: the app plans with what it learnt about them.
 */
function semester(strength: number, days: number, fitted: boolean, seed = 7) {
  const random = numbers(seed);
  const cards = Array.from({ length: days * 10 }, (_, i) => {
    const module = i % 2 ? "hard" : "easy";
    const truth = DEFAULTS.map((w, at) => (at < 4 ? w * strength * (module === "hard" ? 0.5 : 1) : w));
    return { id: `${module}-${i}`, module, truth, memory: null as MemoryState | null, day: 0, state: newCardState() };
  });
  const reviews = new Map<string, ReviewEntry[]>();
  const first = { asked: 0, known: 0 };
  let fit: MemoryFit = NO_FIT;
  let seq = 0;
  for (let d = 0; d < days; d++) {
    const day = START + d;
    if (fitted && d % 7 === 0) fit = fitMemory(reviews, (id) => id.split("-")[0], day, hourAt);
    const seen = (card: (typeof cards)[number]): CardState =>
      fittedState(card.state, memoryOf(reviews.get(card.id) ?? [], fittedWeights(fit, card.module), hourAt), OPTIONS);
    const due = cards.filter((c) => c.state.phase === "review" && seen(c).dueDay <= day);
    for (const card of [...due, ...cards.slice(d * 10, d * 10 + 10)]) {
      let t = learningDayStart(day, 4) + 6 * HOUR;
      do {
        const elapsed = card.memory ? day - card.day : 0;
        const chance = !card.memory
          ? 0.6
          : elapsed
            ? forgettingCurve(card.truth, elapsed, card.memory.stability)
            : 0.95;
        const rating: Rating = random() < chance ? 3 : 1;
        const own = reviews.get(card.id) ?? [];
        // From the second week on, when the fit has something to go by: the first repeat on a later day.
        if (elapsed && d > 14 && own.every((r) => r.day === card.day)) {
          first.asked++;
          first.known += chance;
        }
        const event = {
          id: `d:${seq}`,
          device: "d",
          seq: seq++,
          t,
          kind: "rate" as const,
          cardId: card.id,
          rating,
          durationMs: 0,
        };
        const step = applyCardEvent(card.state, event, OPTIONS);
        card.state = step.state;
        reviews.set(card.id, [...own, step.review!]);
        card.memory = nextMemoryState(card.truth, card.memory, elapsed, rating);
        card.day = day;
        t += 10 * 60_000;
      } while (card.state.phase !== "review");
    }
  }
  return { reviews, known: first.known / first.asked, answers: seq };
}

const moduleOf = (id: string) => id.split("-")[0];

describe("fitMemory", () => {
  it("brings a quick forgetter's first repeats sooner, and spares a strong memory answers", () => {
    const seeds = [7, 8, 9];
    const mean = (of: (seed: number) => number) => seeds.reduce((sum, seed) => sum + of(seed), 0) / seeds.length;
    const quick = (fitted: boolean) => mean((seed) => semester(0.5, 28, fitted, seed).known);
    expect(quick(true)).toBeGreaterThan(quick(false) + 0.02);
    const strong = (fitted: boolean) => mean((seed) => semester(4, 28, fitted, seed).answers);
    expect(strong(true)).toBeLessThan(strong(false) * 0.95);
    expect(mean((seed) => semester(4, 28, true, seed).known)).toBeGreaterThan(0.83);
  });

  it("finds a strong memory, and tells a hard module from an easy one", () => {
    const { reviews } = semester(2, 28, false);
    const fit = fitMemory(reviews, moduleOf, START + 28, hourAt);
    expect(fit.student).toBeGreaterThan(0);
    expect(fit.modules.get("easy")!).toBeGreaterThan(fit.modules.get("hard")!);
    expect(fittedWeights(fit, "easy")[2]!).toBeGreaterThan(DEFAULTS[2]!);
    // Only the first stabilities move.
    expect(fittedWeights(fit, "easy").slice(4)).toEqual(DEFAULTS.slice(4));
    // A module without answers of its own goes by the student.
    expect(fittedWeights(fit, "other")).toEqual(fittedWeights(fit, null));
  });

  it("stays near the defaults on a few answers, and leaves today's out", () => {
    const entry = (day: number, rating: Rating, phaseBefore: ReviewEntry["phaseBefore"]): ReviewEntry => ({
      eventId: `${day}`,
      cardId: "a",
      t: day,
      day,
      rating,
      phaseBefore,
      intervalBefore: 0,
      intervalAfter: 0,
      durationMs: 0,
    });
    const forgotten = new Map([["a", [entry(START, 3, "new"), entry(START + 2, 1, "review")]]]);
    expect(Math.abs(fitMemory(forgotten, moduleOf, START + 3, hourAt).student)).toBeLessThan(0.6);
    expect(fitMemory(forgotten, moduleOf, START + 2, hourAt)).toBe(NO_FIT);
    expect(fitMemory(new Map(), moduleOf, START, hourAt)).toBe(NO_FIT);
  });

  it("is the same whatever order the cards come in", () => {
    const { reviews } = semester(0.6, 14, false);
    const turned = new Map([...reviews].reverse());
    expect(fitMemory(turned, moduleOf, START + 14, hourAt).student).toBe(
      fitMemory(reviews, moduleOf, START + 14, hourAt).student,
    );
  });
});

describe("fittedState", () => {
  it("keeps to the student's longest interval", () => {
    const state: CardState = {
      ...newCardState(),
      phase: "review",
      stability: 1,
      difficulty: 5,
      intervalDays: 1,
      dueDay: 101,
    };
    const longer = { stability: 3, difficulty: 5 };
    expect(fittedState(state, longer, { ...OPTIONS, maximumInterval: 1 })).toMatchObject({
      intervalDays: 1,
      dueDay: 101,
    });
    expect(fittedState(state, longer, OPTIONS)).toMatchObject({ intervalDays: 3, dueDay: 103 });
  });

  const { reviews } = semester(1, 10, false);

  it("equals the log's own stability with the default weights, so nothing moves without answers", () => {
    for (const own of reviews.values()) {
      const memory = memoryOf(own, DEFAULTS, hourAt)!;
      const state: CardState = { ...newCardState(), phase: "review", ...memory, intervalDays: 5, dueDay: START + 5 };
      expect(fittedState(state, memory, OPTIONS)).toBe(state);
    }
  });

  it("shortens the interval with the stability, at least to a day, and leaves learning steps alone", () => {
    const state: CardState = {
      ...newCardState(),
      phase: "review",
      stability: 10,
      difficulty: 5,
      intervalDays: 10,
      dueDay: 110,
    };
    expect(fittedState(state, { stability: 5, difficulty: 5 }, OPTIONS)).toMatchObject({
      stability: 5,
      intervalDays: 5,
      dueDay: 105,
    });
    expect(fittedState(state, { stability: 0.1, difficulty: 5 }, OPTIONS)).toMatchObject({
      intervalDays: 1,
      dueDay: 101,
    });
    const step: CardState = { ...state, phase: "relearning" };
    expect(fittedState(step, { stability: 5, difficulty: 5 }, OPTIONS)).toBe(step);
  });
});

describe("memoryOf", () => {
  it("counts the days between two ratings as the scheduler did when the day's start moved in between", () => {
    const first = learningDayStart(START, 4) + 23 * HOUR;
    const rate = (state: CardState | undefined, t: number, dayStartHour: number) =>
      applyCardEvent(
        state,
        { id: `d:${t}`, device: "d", seq: t, t, kind: "rate", cardId: "c", rating: 3, durationMs: 1000 },
        { ...OPTIONS, dayStartHour },
      );
    const one = rate(undefined, first, 4);
    const two = rate(one.state, first + HOUR / 2, 0);
    // Half an hour apart: the same day by either start, though each was written down by its own.
    expect(two.review!.day - one.review!.day).toBe(1);
    const memory = memoryOf([one.review!, two.review!], DEFAULTS, (t) => (t === first ? 4 : 0))!;
    expect(memory.stability).toBeCloseTo(two.state.stability);
  });
});
