import { describe, expect, it } from "vitest";
import type { IsoDate } from "../time/isoDate";
import { plan, type PlanChapter, type PlanInput } from "./plan";
import type { WeekFactors } from "./types";

const chapters = (weights: number[], shares: number[] = []): PlanChapter[] =>
  weights.map((weight, i) => ({ weight, share: shares[i] ?? 0, deadline: null }));
const input = (over: Partial<PlanInput> & { chapters: PlanChapter[] }): PlanInput => ({
  start: "2026-11-02",
  target: "2026-11-29",
  today: "2026-11-02",
  breaks: [],
  daysOff: [],
  ...over,
});
const targets = (p: { weeks: { target: number }[] }) => p.weeks.map((w) => Math.round(w.target * 100) / 100);

describe("study plan distribution", () => {
  it("spreads work evenly, shifts around breaks/zero-factor weeks, and pulls interim-test deadlines forward", () => {
    const p = plan(input({ chapters: chapters([1, 1, 1, 1]), today: "2026-11-10" }));
    expect(p.due).toEqual(["2026-11-08", "2026-11-15", "2026-11-22", "2026-11-29"]);
    const broken = plan(
      input({ chapters: chapters([1, 1, 1, 1]), breaks: [{ from: "2026-11-16", to: "2026-11-20" }] }),
    );
    expect(broken.due).toEqual(["2026-11-08", "2026-11-15", "2026-11-29", "2026-11-29"]);

    const k = chapters([1, 1, 1, 1]);
    k[2] = { ...k[2]!, deadline: "2026-11-15" };
    const withDeadline = plan(input({ chapters: k }));
    expect(targets(withDeadline)).toEqual([1.5, 3, 3.5, 4]);
    expect(withDeadline.due).toEqual(["2026-11-08", "2026-11-15", "2026-11-15", "2026-11-29"]);
  });

  it("never moves work into past weeks when this or later weeks have less time", () => {
    const six = (today: IsoDate, factors?: WeekFactors) =>
      targets(
        plan(
          input({
            chapters: chapters([1, 1, 1, 1, 1, 1]),
            target: "2026-12-13",
            today,
            ...(factors ? { factors } : {}),
          }),
        ),
      );
    expect(six("2026-11-17")).toEqual([1, 2, 3, 4, 5, 6]);
    expect(six("2026-11-17", { "2026-12-07": 0 })).toEqual([1, 2, 3, 4.5, 6, 6]);
    expect(six("2026-11-17", { "2026-11-16": 0 })).toEqual([1, 2, 2, 3.33, 4.67, 6]);
    const lastZero = plan(
      input({
        chapters: chapters([1, 1, 1, 1, 1, 1]),
        target: "2026-12-13",
        today: "2026-12-09",
        factors: { "2026-12-07": 0 },
      }),
    );
    expect(lastZero.due.slice(0, 5)).toEqual(["2026-11-08", "2026-11-15", "2026-11-22", "2026-11-29", "2026-12-06"]);
  });
});
