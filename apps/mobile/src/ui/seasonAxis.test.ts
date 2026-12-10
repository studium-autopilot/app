import type { ExamOverview, ExamPeriod } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { examSeason, type SeasonMonth } from "./examSeason";
import { axisLabels } from "./seasonAxis";

const MAIN: ExamPeriod = { semester: "WS 2026/27", sitting: "main", start: "2027-01-29", end: "2027-02-13", estimated: false };
const RESIT: ExamPeriod = { semester: "WS 2026/27", sitting: "resit", start: "2027-03-30", end: "2027-04-10", estimated: true };
/** The demo's estimated Haupttermin of SS 2027, as the card on 20.02. draws it. */
const SUMMER: ExamPeriod = { semester: "SS 2027", sitting: "main", start: "2027-07-16", end: "2027-07-30", estimated: true };

const entry = (period: ExamPeriod) => ({ period, exams: [], otherSitting: [], registration: null, due: [] });
const overview = (periods: ExamPeriod[]): ExamOverview => ({ periods: periods.map(entry), dateToFollow: [], outsidePeriods: [], windows: [], registrationOf: {} });

/** The labels as laid out (12 pt, "heute" semibold), a little wider than SF Pro sets them. */
const NAME: Readonly<Record<number, number>> = { 1: 21, 2: 22, 3: 24, 4: 21, 5: 22, 6: 21, 7: 18, 8: 22, 11: 23, 12: 23 };
const sizes = { month: (m: SeasonMonth) => NAME[m.month]!, today: 34, inset: 4, gap: 4 };

describe("axisLabels", () => {
  // Philip's situation (05.12.) and the dates the review shot, on a 320 pt phone (chart 278 pt), Philip's iPhone 12 (348 pt) and
  // an iPad (1294 pt).
  const dates: [string, ExamPeriod[]][] = [
    ["2026-12-05", [MAIN, RESIT]],
    ["2027-02-01", [MAIN, RESIT]],
    ["2027-02-20", [RESIT, SUMMER]],
    ["2027-04-05", [RESIT, SUMMER]],
  ];
  const cases = dates.flatMap(([today, periods]) => [278, 348, 1294].map((width) => [today, width, periods] as const));

  it.each(cases)("keeps every month name on its line or leaves it out, never two or the only one, clear of 'heute' (%s, %d pt)", (today, width, periods) => {
    const season = examSeason(overview(periods), today)!;
    const { todayLeft, todayRow, months } = axisLabels(season.months, season.today, width, sizes);
    // Review 06.12.: "heute Dez" put Dez 120 pt right of its line, "heute Apr" three weeks into April.
    for (const { month, left } of months) expect([month.month, left]).toEqual([month.month, month.at * width + sizes.inset]);
    expect(season.months.length - months.length).toBeLessThanOrEqual(1);
    expect(months.length).toBeGreaterThanOrEqual(1);
    const boxes = [...(todayRow === 0 ? [[todayLeft, todayLeft + sizes.today]] : []), ...months.map(({ month, left }) => [left, left + sizes.month(month)])].sort((a, b) => a[0]! - b[0]!);
    boxes.forEach((box, i) => i > 0 && expect(box[0]! - boxes[i - 1]![1]!).toBeGreaterThanOrEqual(sizes.gap));
    expect(Math.min(todayLeft, ...boxes.map((b) => b[0]!))).toBeGreaterThanOrEqual(0);
    expect(Math.max(todayLeft + sizes.today, ...boxes.map((b) => b[1]!))).toBeLessThanOrEqual(width);
    // "heute" stays beside its line: it covers it or ends at most its inset away.
    const line = season.today * width;
    expect(todayLeft - sizes.inset).toBeLessThanOrEqual(line);
    expect(todayLeft + sizes.today + sizes.inset).toBeGreaterThanOrEqual(line);
  });

  it("stays among the months and leaves out the one name it would cover, Dez on 05.12. on a phone", () => {
    const season = examSeason(overview([MAIN, RESIT]), "2026-12-05")!;
    const { todayRow, months } = axisLabels(season.months, season.today, 348, sizes);
    expect([todayRow, months.map(({ month }) => month.month)]).toEqual([0, [1, 2, 3, 4]]);
  });

  it("goes to a line of its own under the months where every place would hide the only one", () => {
    const only = [{ at: 0 }];
    const line = axisLabels(only, 0.02, 278, { ...sizes, month: () => 22 });
    expect([line.todayRow, line.months]).toEqual([1, [{ month: only[0], left: sizes.inset }]]);
  });
});
