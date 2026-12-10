import { describe, expect, it } from "vitest";
import type { IsoDate } from "../time/isoDate";
import { expectedWeight, semesterChart, type ChartModule } from "./chart";
import { plan } from "./plan";

/** A module of four equal chapters, an hour each, planned 2.–29.11. (four weeks), exam Thu 10.12. */
function module(over: { code?: string; shares?: number[]; today: IsoDate; late?: boolean; behind?: boolean; ects?: number | null; start?: IsoDate }): ChartModule {
  const shares = over.shares ?? [0, 0, 0, 0];
  const studyPlan = plan({
    chapters: shares.map((share) => ({ weight: 1, share, deadline: null })),
    start: over.start ?? "2026-11-02",
    target: "2026-11-29",
    today: over.today,
    breaks: [],
    daysOff: [],
  });
  return {
    moduleCode: over.code ?? "S100",
    ects: over.ects === undefined ? 6 : over.ects,
    plan: studyPlan,
    chapters: shares.map((share) => ({ weight: 1, minutes: 60, share, late: over.late ?? true })),
    target: "2026-11-29",
    exam: "2026-12-10",
    interimTests: [],
    behind: over.behind ?? false,
  };
}

const round = (n: number | null) => (n === null ? null : Math.round(n * 1000) / 1000);

describe("semesterChart", () => {
  it("puts each week's planned work on the axis, understood from a chapter's start, and the lane where progress stands", () => {
    const today = "2026-11-11";
    const chart = semesterChart([module({ shares: [1, 0.5, 0, 0], today })], [], today)!;
    expect([chart.start, chart.days, chart.weeks.length, chart.currentWeek]).toEqual(["2026-11-02", 42, 6, 1]);
    expect(chart.weeks.map((w) => w.modules.map((m) => [m.understood, m.open, m.overdue, m.chapters]))).toEqual([
      [[60, 0, 0, [0]]],
      [[30, 30, 0, [1]]],
      [[0, 60, 0, [2]]],
      [[0, 60, 0, [3]]],
      [],
      [],
    ]);
    expect(chart.maxMinutes).toBe(60);
    const lane = chart.lanes[0]!;
    // 1.5 chapters understood: halfway through the second week's work, a day and a half ahead of today.
    expect(round(lane.progress)).toBe(round(10.5 / 42));
    expect(round(chart.today)).toBe(round(9.5 / 42));
    expect(lane.overdueTo).toBeNull();
    expect([round(lane.start), round(lane.target), round(lane.exam)]).toEqual([0, round(28 / 42), round(38.5 / 42)]);
    expect([lane.understood, round(lane.expected)]).toEqual([0.375, round((1 + 2.5 / 7) / 4)]);
    expect(chart.months).toEqual([
      { x: 0, month: 11 },
      { x: 29 / 42, month: 12 },
    ]);
  });

  it("counts open work of a past week as overdue only where it is late, and a module behind shows the stretch to today", () => {
    const today = "2026-11-18";
    const late = semesterChart([module({ shares: [1, 0, 0, 0], today, behind: true })], [], today)!;
    expect(late.weeks[1]!.modules[0]).toMatchObject({ understood: 0, open: 0, overdue: 60 });
    expect(late.weeks[2]!.modules[0]).toMatchObject({ open: 60, overdue: 0 });
    const lane = late.lanes[0]!;
    expect(round(lane.progress)).toBe(round(7 / 42));
    expect(round(lane.overdueTo)).toBe(round(16.5 / 42));
    const notYet = semesterChart([module({ shares: [1, 0, 0, 0], today, late: false })], [], today)!;
    expect(notYet.weeks[1]!.modules[0]).toMatchObject({ open: 60, overdue: 0 });
    expect(notYet.lanes[0]!.overdueTo).toBeNull();
  });

  it("stacks modules per week, weights the overall share by ECTS (5 when unknown) and spans all of them", () => {
    const today = "2026-11-02";
    const a = module({ code: "S100", shares: [1, 1, 1, 1], today, ects: 9 });
    const b = { ...module({ code: "B110", today, ects: null, start: "2026-10-26" }), exam: "2027-02-08" };
    const chart = semesterChart([a, b], [{ from: "2026-12-21", to: "2027-01-06" }], today)!;
    expect(chart.start).toBe("2026-10-26");
    expect(chart.weeks[chart.weeks.length - 1]!.monday).toBe("2027-02-08");
    expect(chart.weeks[1]!.modules.map((m) => m.moduleCode)).toEqual(["S100", "B110"]);
    expect(chart.weeks[1]!.minutes).toBe(60 + chart.weeks[1]!.modules[1]!.open);
    expect(chart.lanes[0]!.progress).toBe(chart.lanes[0]!.target);
    expect(chart.understood).toBeCloseTo(9 / 14);
    expect(chart.lanes.map((l) => l.weight)).toEqual([9 / 14, 5 / 14]);
    expect(chart.breaks).toHaveLength(1);
    expect(chart.breaks[0]!.to).toBeGreaterThan(chart.breaks[0]!.from);
  });

  it("keeps interim tests on the axis once and in order; nothing to plan gives no chart", () => {
    const today = "2026-11-02";
    const m = { ...module({ today }), interimTests: ["2026-11-27", "2026-11-13", "2026-11-27", "2027-05-01"] };
    expect(semesterChart([m], [], today)!.lanes[0]!.interimTests.map(round)).toEqual([round(11.5 / 42), round(25.5 / 42)]);
    const empty = { ...m, chapters: [], plan: { ...m.plan, total: 0 } };
    expect(semesterChart([empty], [], today)).toBeNull();
  });

  it("is outside the axis before the plan and after the last exam", () => {
    const before = semesterChart([module({ today: "2026-10-20" })], [], "2026-10-20")!;
    expect([before.today, before.currentWeek]).toEqual([null, -1]);
    expect(before.lanes[0]!.expected).toBe(0);
  });
});

describe("expectedWeight", () => {
  it("is last week's target plus this week's part by the middle of today", () => {
    const p = plan({ chapters: [1, 1].map((weight) => ({ weight, share: 0, deadline: null })), start: "2026-11-02", target: "2026-11-15", today: "2026-11-02", breaks: [], daysOff: [] });
    expect(expectedWeight(p, "2026-11-01")).toBe(0);
    expect(expectedWeight(p, "2026-11-08")).toBeCloseTo(6.5 / 7);
    expect(expectedWeight(p, "2026-11-11")).toBeCloseTo(1 + 2.5 / 7);
    expect(expectedWeight(p, "2026-12-01")).toBe(2);
  });
});
