import { describe, expect, it } from "vitest";
import type { ChartLane, SemesterChart } from "@studium-autopilot/core";
import { axisNow, catchUpWeeks, chipRows, freeStretch, hourTicks, markRows, planWeeks, type OverdueModule } from "./planWeeksModel";

const lane = (moduleCode: string, exam: number, interimTests: number[] = []): ChartLane => ({
  moduleCode,
  start: 0,
  progress: 0,
  overdueTo: null,
  target: 0.5,
  exam,
  interimTests,
  understood: 0,
  expected: 0,
  weight: 0.5,
});
const load = (moduleCode: string, open: number, overdue = 0, understood = 0) => ({ moduleCode, understood, open, overdue, chapters: [0] });
// Six weeks from Mo 26.10.: two past (with overdue work), this one (09.11.), three ahead; a break in the fifth week.
const chart: SemesterChart = {
  start: "2026-10-26",
  days: 42,
  weeks: [
    { monday: "2026-10-26", minutes: 120, modules: [load("S100", 0, 60), load("B110", 0, 60)] },
    { monday: "2026-11-02", minutes: 120, modules: [load("S100", 0, 60), load("B110", 60)] },
    { monday: "2026-11-09", minutes: 240, modules: [load("S100", 90, 0, 30), load("B110", 120)] },
    { monday: "2026-11-16", minutes: 180, modules: [load("S100", 180)] },
    { monday: "2026-11-23", minutes: 0, modules: [] },
    { monday: "2026-11-30", minutes: 0, modules: [] },
  ],
  maxMinutes: 240,
  currentWeek: 2,
  today: 0.4,
  months: [
    { x: 0, month: 10 },
    { x: 6 / 42, month: 11 },
  ],
  breaks: [{ from: 28 / 42, to: 35 / 42 }],
  lanes: [lane("S100", 38.5 / 42, [23.5 / 42]), lane("B110", 39.5 / 42)],
  understood: 0,
  expected: 0.3,
};
const behind = (moduleCode: string, overdue: number): OverdueModule => ({ moduleCode, overdue });
const onTrack = (moduleCode: string): OverdueModule => ({ moduleCode, overdue: 0 });

describe("planWeeks", () => {
  it("draws from this week to the last exam week, with exams and interim tests in their weeks", () => {
    const weeks = planWeeks(chart, [onTrack("S100"), onTrack("B110")], "2026-11-12")!;
    expect(weeks.from).toBe(2);
    expect(weeks.current).toBe(0);
    expect(weeks.weeks.map((w) => [w.monday, w.planned, w.understood, w.open, w.exams, w.tests])).toEqual([
      ["2026-11-09", 240, 30, 210, [], []],
      ["2026-11-16", 180, 0, 180, [], ["S100"]],
      ["2026-11-23", 0, 0, 0, [], []],
      ["2026-11-30", 0, 0, 0, ["S100", "B110"], []],
    ]);
    expect(weeks.breaks).toEqual([{ from: 2, to: 3 }]);
    // The month that began before the drawn weeks is left out; "diese Woche" stands under the first.
    expect(weeks.months).toEqual([]);
    expect(weeks.preparation).toEqual({ from: 2, to: 4 });
  });

  it("spreads the overdue work of modules with overdue chapters over this and the next two weeks, as the headline says", () => {
    const weeks = planWeeks(chart, [behind("S100", 2), behind("B110", 1)], "2026-11-12")!;
    // 180 minutes overdue (S100 120, B110 60), three chapters: a third in each of three weeks.
    expect(weeks.weeks.map((w) => w.catchUp)).toEqual([60, 60, 60, 0]);
    expect(weeks.maxMinutes).toBe(300);
    // Only modules with overdue chapters count: S100 alone, two chapters, all of it this week.
    expect(planWeeks(chart, [behind("S100", 2), onTrack("B110")], "2026-11-12")!.weeks.map((w) => w.catchUp)).toEqual([120, 0, 0, 0]);
  });

  it("draws every week before the plan begins, and nothing once the last exam week is over", () => {
    const before = planWeeks({ ...chart, currentWeek: -1, today: null }, [], "2026-10-20")!;
    expect([before.from, before.current, before.weeks.length]).toEqual([0, -1, 6]);
    expect(before.weeks.every((w) => w.catchUp === 0)).toBe(true);
    expect(before.months).toEqual([{ at: 6 / 7, month: 11 }]);
    expect(planWeeks({ ...chart, currentWeek: -1, today: null }, [], "2026-12-07")).toBeNull();
  });
});

describe("catchUpWeeks", () => {
  it("catches up to two chapters this week, more over three weeks", () => {
    expect([1, 2, 3, 11].map(catchUpWeeks)).toEqual([1, 1, 3, 3]);
  });
});

describe("hourTicks", () => {
  it("steps whole hours two or three times up to the busiest week, the unit on the top line only", () => {
    expect(hourTicks(0)).toEqual({ hours: 1, ticks: [{ hours: 1, label: "1 Std." }] });
    expect(hourTicks(450).ticks.map((t) => t.label)).toEqual(["4", "8 Std."]);
    expect(hourTicks(630)).toEqual({
      hours: 12,
      ticks: [
        { hours: 4, label: "4" },
        { hours: 8, label: "8" },
        { hours: 12, label: "12 Std." },
      ],
    });
    expect(hourTicks(150).ticks.map((t) => t.label)).toEqual(["1", "2", "3 Std."]);
    expect(hourTicks(14 * 60).hours).toBe(15);
  });
});

describe("chipRows", () => {
  const rows = (placed: { row: number }[]) => placed.map((p) => p.row);

  it("puts a chip in the first row where it doesn't touch the one before, in week order", () => {
    // Weeks 20 pt wide, chips 40 pt with 3 pt between: weeks 0 and 3 share a row, 1 and 5 the next.
    expect(rows(chipRows([0, 1, 3, 5], 20, 40, 200))).toEqual([0, 1, 0, 1]);
    expect(rows(chipRows([5, 0], 20, 40, 200))).toEqual([0, 0]);
    // Three exams in one week stack.
    expect(rows(chipRows([3, 3, 3], 60, 56, 600))).toEqual([0, 1, 2]);
    expect(chipRows([], 20, 40, 200)).toEqual([]);
  });

  it("keeps chips inside the weeks and places them where they are drawn", () => {
    // The first week's chip starts at the left edge, the last week's ends at the right one.
    expect(chipRows([0, 9], 20, 40, 200).map((p) => p.left)).toEqual([0, 160]);
    // Week 8's chip would end at 190, week 9's starts at 160 once kept inside: they can't share a row.
    expect(chipRows([8, 9], 20, 40, 200)).toEqual([
      { left: 150, row: 0 },
      { left: 160, row: 1 },
    ]);
  });
});

describe("markRows", () => {
  it("puts the code to the right of its dot, or to its left at the weeks' right end", () => {
    // Weeks 22 pt wide (a phone's 14 weeks), marks 40 pt (dot, space, "B180"): week 3's dot is centred at 77, its code runs right.
    expect(markRows([3], [40], 22, 308)).toEqual([{ left: 73, row: 0, flipped: false }]);
    // Week 13's dot is centred at 297: the code would end at 333, past 308, so it stands left of the dot.
    expect(markRows([13], [40], 22, 308)).toEqual([{ left: 261, row: 0, flipped: true }]);
  });

  it("gives marks that would touch rows of their own, and lets apart ones share a row", () => {
    // B180 in week 11 and S100 in week 13, two weeks apart on a phone (review o4 #8): the second flips left and would touch.
    expect(markRows([11, 13], [40, 40], 22, 308).map((p) => p.row)).toEqual([0, 1]);
    expect(markRows([2, 9], [40, 40], 22, 308).map((p) => p.row)).toEqual([0, 0]);
    expect(markRows([], [], 22, 308)).toEqual([]);
  });
});

describe("axisNow", () => {
  it("names this week in full where the first month leaves room, else \"jetzt\", and never takes a month's place", () => {
    expect(axisNow(null, 1)).toBe("diese Woche");
    expect(axisNow(120, 1)).toBe("diese Woche");
    // A phone: "Dez" starts 70 pt in, where "diese Woche" (72 pt) would run into it (review o4 #8).
    expect(axisNow(70, 1)).toBe("jetzt");
    expect(axisNow(30, 1)).toBeNull();
  });
});

describe("freeStretch", () => {
  it("takes the longest part of the preparation weeks that no break crosses", () => {
    // The demo: the break runs 6.3–8.4, preparation from 8 to 14: it starts where the break ends.
    expect(freeStretch({ from: 8, to: 14 }, [{ from: 6.3, to: 8.4 }])).toEqual({ from: 8.4, to: 14 });
    // A break inside it: the longer side.
    expect(freeStretch({ from: 5, to: 14 }, [{ from: 6.3, to: 8.4 }])).toEqual({ from: 8.4, to: 14 });
    expect(freeStretch({ from: 2, to: 9 }, [{ from: 6.3, to: 8.4 }])).toEqual({ from: 2, to: 6.3 });
    expect(freeStretch({ from: 3, to: 5 }, [{ from: 6.3, to: 8.4 }])).toEqual({ from: 3, to: 5 });
    expect(freeStretch({ from: 7, to: 8 }, [{ from: 6.3, to: 8.4 }])).toBeNull();
  });
});
