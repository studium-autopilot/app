import { describe, expect, it } from "vitest";
import { seededUnit } from "../hash";
import { addDays, mondayOf, weekday, type IsoDate } from "../time/isoDate";
import { plan, type PlanChapter, type PlanInput } from "./plan";
import type { Break, WeekFactors } from "./types";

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

describe("plan", () => {
  it("spreads the work evenly, a break week shifts it, weights follow pages", () => {
    const p = plan(input({ chapters: chapters([1, 1, 1, 1]), today: "2026-11-10" }));
    expect(p.due).toEqual(["2026-11-08", "2026-11-15", "2026-11-22", "2026-11-29"]);
    expect([p.currentWeek, p.total]).toEqual([1, 4]);
    const q = plan(input({ chapters: chapters([1, 1, 1, 1]), breaks: [{ from: "2026-11-16", to: "2026-11-20" }] }));
    expect(q.due).toEqual(["2026-11-08", "2026-11-15", "2026-11-29", "2026-11-29"]);
    const r = plan(input({ chapters: chapters([90, 30], [0.5, 0]) }));
    expect(r.due).toEqual(["2026-11-22", "2026-11-29"]);
    expect(r.done).toBe(45);
    expect(plan(input({ chapters: chapters([1]), target: "2026-11-08", today: "2026-10-20" })).currentWeek).toBe(-1);
    expect(plan(input({ chapters: chapters([1]), target: "2026-11-08", today: "2026-11-20" })).currentWeek).toBe(1);
  });

  it("an interim-test deadline pulls its chapters forward, then the plan continues evenly", () => {
    const k = chapters([1, 1, 1, 1]);
    k[2] = { ...k[2]!, deadline: "2026-11-15" };
    const p = plan(input({ chapters: k }));
    expect(targets(p)).toEqual([1.5, 3, 3.5, 4]);
    expect(p.due).toEqual(["2026-11-08", "2026-11-15", "2026-11-15", "2026-11-29"]);
    const easy = chapters([1, 1, 1, 1]);
    easy[0] = { ...easy[0]!, deadline: "2026-11-22" };
    expect(plan(input({ chapters: easy })).due).toEqual(["2026-11-08", "2026-11-15", "2026-11-22", "2026-11-29"]);
    const midweek = chapters([1, 1, 1, 1]);
    midweek[0] = { ...midweek[0]!, deadline: "2026-11-04" };
    expect(plan(input({ chapters: midweek })).due[0], "a deadline before the first Sunday can only be met there").toBe("2026-11-08");
  });

  it("a week without time carries nothing; all weeks without time still give a plan", () => {
    const q = plan(input({ chapters: chapters([1, 1, 1, 1]), factors: { "2026-11-16": 0 } }));
    expect(q.due).toEqual(["2026-11-08", "2026-11-15", "2026-11-29", "2026-11-29"]);
    expect(plan(input({ chapters: chapters([1]), target: "2026-11-08", factors: { "2026-11-02": 0 } })).due[0]).toBe("2026-11-08");
  });

  it("less time in a later week moves nothing into past weeks or this one (P0–P4)", () => {
    const six = (today: IsoDate, factors?: WeekFactors) =>
      targets(plan(input({ chapters: chapters([1, 1, 1, 1, 1, 1]), target: "2026-12-13", today, ...(factors ? { factors } : {}) })));
    expect(six("2026-11-17")).toEqual([1, 2, 3, 4, 5, 6]);
    expect(six("2026-11-17", { "2026-12-07": 0 })).toEqual([1, 2, 3, 4.5, 6, 6]);
    expect(six("2026-11-17", { "2026-11-09": 0 }), "a past week without time counts").toEqual([1.2, 1.2, 2.4, 3.6, 4.8, 6]);
    expect(six("2026-11-17", { "2026-11-16": 0 })).toEqual([1, 2, 2, 3.33, 4.67, 6]);
    expect(six("2026-10-28", { "2026-12-07": 0 }), "before the start every factor counts").toEqual([1.2, 2.4, 3.6, 4.8, 6, 6]);
  });

  it("regression: no time in the last week (this week) leaves past weeks alone", () => {
    const p = plan(input({ chapters: chapters([1, 1, 1, 1, 1, 1]), target: "2026-12-13", today: "2026-12-09", factors: { "2026-12-07": 0 } }));
    expect(targets(p)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(p.due.slice(0, 5)).toEqual(["2026-11-08", "2026-11-15", "2026-11-22", "2026-11-29", "2026-12-06"]);
  });
});

/** Seeded random cases: same cases on every run and machine. */
function cases(count: number) {
  const out: { input: PlanInput; factors: WeekFactors; label: string }[] = [];
  for (let n = 0; n < count; n++) {
    let k = 0;
    const r = () => seededUnit(`plan:${n}:${k++}`);
    const int = (min: number, max: number) => min + Math.floor(r() * (max - min + 1));
    const start = addDays("2026-10-05", int(0, 20));
    const target = addDays(start, int(7, 110));
    const list: PlanChapter[] = Array.from({ length: int(1, 10) }, () => ({
      weight: int(1, 100),
      share: [0, 0, 0.5, 1][int(0, 3)]!,
      deadline: r() < 0.3 ? addDays(start, int(-14, 130)) : null,
    }));
    const breaks: Break[] = r() < 0.5 ? [{ from: addDays(start, int(20, 60)), to: addDays(start, int(61, 75)) }] : [];
    const factors: Record<IsoDate, number> = {};
    for (let w = 0; w < 20; w++) if (r() < 0.3) factors[addDays(mondayOf(start), 7 * w)] = [0, 0.25, 0.5, 0.75][int(0, 3)]!;
    out.push({ input: { chapters: list, start, target, today: addDays(start, int(-14, 130)), breaks, daysOff: [] }, factors, label: `case ${n}` });
  }
  return out;
}

const sundayOnOrBefore = (day: IsoDate) => (weekday(day) === 7 ? day : addDays(mondayOf(day), -1));

describe("plan properties", () => {
  const all = cases(300);

  it("due dates never decrease along the chapters, and the last week reaches the total", () => {
    for (const c of all) {
      const p = plan({ ...c.input, factors: c.factors });
      for (let i = 1; i < p.due.length; i++) expect(p.due[i]! >= p.due[i - 1]!, c.label).toBe(true);
      expect(p.weeks[p.weeks.length - 1]!.target, c.label).toBeCloseTo(p.total, 6);
      for (let i = 1; i < p.weeks.length; i++) expect(p.weeks[i]!.target >= p.weeks[i - 1]!.target - 1e-9, c.label).toBe(true);
    }
  });

  it("meets every deadline that lies within the plan's weeks", () => {
    for (const c of all) {
      const p = plan({ ...c.input, factors: c.factors });
      const first = addDays(p.weeks[0]!.monday, 6);
      const last = addDays(p.weeks[p.weeks.length - 1]!.monday, 6);
      c.input.chapters.forEach((chapter, i) => {
        if (!chapter.deadline) return;
        const sunday = sundayOnOrBefore(chapter.deadline);
        if (sunday < first || sunday > last) return;
        expect(p.due[i]! <= chapter.deadline, `${c.label} chapter ${i}`).toBe(true);
      });
    }
  });

  it("factors of this and later weeks never change past weeks, for every current week incl. the last and after", () => {
    for (const c of all.slice(0, 120)) {
      const weeks = plan(c.input).weeks;
      for (let current = -1; current <= weeks.length; current++) {
        const today = current < 0 ? addDays(weeks[0]!.monday, -3) : current >= weeks.length ? addDays(weeks[weeks.length - 1]!.monday, 9) : addDays(weeks[current]!.monday, 2);
        const pastOnly = Object.fromEntries(Object.entries(c.factors).filter(([monday]) => monday < (weeks[current]?.monday ?? "9999")));
        const withAll = plan({ ...c.input, today, factors: c.factors });
        const withPast = plan({ ...c.input, today, factors: pastOnly });
        for (let i = 0; i < Math.min(current, weeks.length); i++) {
          expect(withAll.weeks[i]!.target, `${c.label} current ${current} week ${i}`).toBeCloseTo(withPast.weeks[i]!.target, 9);
        }
      }
    }
  });
});
