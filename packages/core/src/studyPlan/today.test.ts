import { describe, expect, it } from "vitest";
import { seededUnit } from "../hash";
import { addDays, mondayOf, type IsoDate } from "../time/isoDate";
import { plan, type StudyPlan } from "./plan";
import {
  DEFAULT_DAILY_MINUTES,
  chapterMinutes,
  checkKeys,
  fillToday,
  minutesForDate,
  normalizeDailyMinutes,
  todayCandidates,
  type ChapterPick,
  type TodayModule,
  type TodayPick,
} from "./today";

const studyPlan = (weeks: [IsoDate, number][], due: IsoDate[], total: number): StudyPlan => ({
  weeks: weeks.map(([monday, target]) => ({ monday, capacity: 1, fullCapacity: 1, target })),
  due,
  total,
  done: 0,
  currentWeek: 0,
});
type Over = Partial<{ share: number; available: boolean; reached: boolean; minutes: number; parts: { key: string; done: boolean }[] }>;
const chapter = (key: string, over: Over = {}) => ({
  key,
  weight: 1,
  share: 0,
  available: true,
  reached: true,
  minutes: 60,
  parts: [],
  ...over,
});
const label = (c: TodayPick) => (c.kind === "chapter" ? c.key : c.todoId);
const parts = (n: number, done = 0) => Array.from({ length: n }, (_, i) => ({ key: `p${i + 1}`, done: i < done }));

describe("study time and chapter minutes", () => {
  it("reads minutes per weekday with defaults for missing or unreasonable values", () => {
    expect(normalizeDailyMinutes(undefined)).toEqual([...DEFAULT_DAILY_MINUTES]);
    expect(normalizeDailyMinutes([90, "60", -5, 999, 0])).toEqual([90, 60, 120, 120, 0, 60, 0]);
    expect(minutesForDate([1, 2, 3, 4, 5, 6, 7], "2026-11-02")).toBe(1);
    expect(minutesForDate([1, 2, 3, 4, 5, 6, 7], "2026-11-08")).toBe(7);
  });
  it("estimates a chapter from pages, sub-chapters or a flat 45 minutes, at least 15, times the time level", () => {
    expect(chapterMinutes({ pages: 34, partCount: 0, level: "normal" })).toBe(70);
    expect(chapterMinutes({ pages: null, partCount: 3, level: "normal" })).toBe(60);
    expect(chapterMinutes({ pages: null, partCount: 0, level: "normal" })).toBe(45);
    expect(chapterMinutes({ pages: 4, partCount: 0, level: "normal" })).toBe(15);
    expect(chapterMinutes({ pages: 30, partCount: 0, level: "more" })).toBe(90);
  });
});

describe("todayCandidates and fillToday", () => {
  // Today Tue 3.11.2026, the week ends Sun 8.11.
  const today = "2026-11-03";
  const modules: TodayModule[] = [
    { moduleCode: "X100", preLearn: true, classSoon: false, chapters: [chapter("x1"), chapter("x2")],
      plan: studyPlan([["2026-10-19", 1], ["2026-10-26", 1], ["2026-11-02", 2]], ["2026-10-25", "2026-11-08"], 2) },
    { moduleCode: "Y200", preLearn: true, classSoon: false, chapters: [chapter("y1", { available: false }), chapter("y2")],
      plan: studyPlan([["2026-11-02", 1], ["2026-11-09", 2]], ["2026-11-08", "2026-11-15"], 2) },
    { moduleCode: "Z300", preLearn: true, classSoon: true, chapters: [chapter("z1"), chapter("z2", { share: 1 })],
      plan: studyPlan([["2026-11-02", 1], ["2026-11-09", 2]], ["2026-11-08", "2026-11-15"], 2) },
  ];
  const todos = [
    { id: "a", text: "Übung 02 lösen", moduleCode: "Y200", due: "2026-11-04", done: false },
    { id: "b", text: "Alt", due: "2026-10-20", done: false },
    { id: "c", text: "Lesen", due: "2026-11-06", done: false },
    { id: "d", text: "Erledigt", due: "2026-11-03", done: true },
    { id: "e", text: "Ohne Datum", done: false },
  ];
  const all = todayCandidates(modules, todos, today);

  it("orders overdue work, to-dos by tomorrow, modules with a class soon, the rest of the week, near to-dos; never next week", () => {
    expect(all.map((c) => [label(c), c.rank])).toEqual([["x1", 0], ["a", 1], ["z1", 2], ["x2", 3], ["c", 4]]);
    expect(all[0]).toMatchObject({ kind: "chapter", id: "c|x1", overdue: true, from: 0, to: 1, minutes: 60, parts: [], due: "2026-10-25" });
  });

  it("fills the study time in order; one item always", () => {
    expect(fillToday(all, 120).map(label)).toEqual(["x1", "a", "z1"]);
    expect(fillToday(all, 30).map(label)).toEqual(["x1"]);
    expect(fillToday(all, 0)).toEqual([]);
    expect(fillToday(all, 999)).toHaveLength(5);
  });

  it("regression: the day stays put; a checked row uses up its time and the list doesn't refill", () => {
    const first = fillToday(all, 120);
    expect(fillToday(all, 120, first.slice(0, 1))).toEqual(first.slice(1));
    expect(fillToday(all, 120, first.slice(0, 2))).toEqual(first.slice(2));
    expect(fillToday(all, 120, first)).toEqual([]);
  });

  it("regression: a part shows today's minutes, and its check ticks nothing", () => {
    const big = (key: string, rank: number, minutes: number): ChapterPick =>
      ({ kind: "chapter", id: `c|${key}`, moduleCode: "X100", index: 0, key, rank, due: today, from: 0, to: 1, parts: [], minutes, overdue: rank === 0 });
    const list = [big("g", 0, 200), big("h", 3, 45)];
    expect(fillToday(list, 120).map((x) => [label(x), x.minutes, x.kind === "chapter" && x.part])).toEqual([["g", 120, 200]]);
    expect(fillToday(list, 120, [big("d", 0, 100)])[0]).toMatchObject({ minutes: 30, part: 200 });
    const whole = fillToday([big("k", 0, 70)], 60)[0]!;
    expect(whole).toMatchObject({ minutes: 70 });
    expect(checkKeys(whole)).toEqual(["k"]);
    expect(checkKeys(fillToday(list, 120)[0]!)).toEqual([]);
    expect(checkKeys(all.find((c) => c.kind === "todo")!)).toEqual([]);
  });

  it("offers a chapter without sub-chapters that the plan spreads over weeks as this week's part", () => {
    const m: TodayModule = {
      ...modules[0]!,
      chapters: [chapter("x1", { share: 1 }), chapter("x2", { minutes: 120 })],
      plan: studyPlan([["2026-10-26", 1], ["2026-11-02", 1.5], ["2026-11-09", 2]], ["2026-11-01", "2026-11-15"], 2),
    };
    expect(todayCandidates([m], [], today)).toMatchObject([{ key: "x2", from: 0, to: 0.5, minutes: 60, part: 120, parts: [] }]);
  });

  it("regression: a chapter with sub-chapters comes as its next unticked ones, and the check ticks exactly those", () => {
    const m: TodayModule = {
      ...modules[0]!,
      chapters: [chapter("x1", { share: 1 }), chapter("x2", { share: 2 / 6, parts: parts(6, 2) })],
      plan: studyPlan([["2026-10-26", 1], ["2026-11-02", 1 + 5 / 6], ["2026-11-09", 2]], ["2026-11-01", "2026-11-15"], 2),
    };
    const [pick] = todayCandidates([m], [], today);
    expect(pick).toMatchObject({ key: "x2", parts: ["p3", "p4", "p5"], from: 2 / 6, to: 5 / 6, minutes: 30 });
    expect(pick!.kind === "chapter" && pick!.part).toBeUndefined();
    expect(checkKeys(pick!)).toEqual(["p3", "p4", "p5"]);
  });

  it("cuts a big chapter with sub-chapters to the ones that fit today, at least one", () => {
    const m: TodayModule = { ...modules[0]!, chapters: [chapter("x1", { share: 1 }), chapter("x2", { minutes: 200, parts: parts(10) })] };
    const [pick] = fillToday(todayCandidates([m], [], today), 60);
    expect(pick).toMatchObject({ parts: ["p1", "p2", "p3"], from: 0, minutes: 60 });
    expect(pick!.kind === "chapter" && pick!.to).toBeCloseTo(0.3);
    expect(fillToday(todayCandidates([m], [], today), 10)[0]).toMatchObject({ parts: ["p1"], minutes: 20 });
  });

  it("leaves out chapters the lecture hasn't reached when pre-learning is off", () => {
    const m: TodayModule = { ...modules[0]!, preLearn: false, chapters: [chapter("x1", { reached: false }), chapter("x2")] };
    expect(todayCandidates([m], [], today).map(label)).toEqual(["x2"]);
  });

  it("regression: a chapter the plan spreads over several weeks shows up every week with that week's part", () => {
    const start = "2026-11-02";
    const weights = [10, 60, 10];
    for (let week = 1; week < 6; week++) {
      const day = addDays(start, 7 * week + 2);
      const p = plan({ chapters: weights.map((weight) => ({ weight, share: 0, deadline: null })), start, target: "2026-12-20", today: day, breaks: [], daysOff: [] });
      const m: TodayModule = {
        moduleCode: "X100", preLearn: true, classSoon: false, plan: p,
        chapters: weights.map((weight, i) => ({ key: `k${i}`, weight, share: i === 0 ? 1 : 0, available: true, reached: true, minutes: weight * 2, parts: [] })),
      };
      const thisWeek = todayCandidates([m], [], day).filter((c) => c.kind === "chapter");
      expect(thisWeek.length, `week ${week}`).toBeGreaterThan(0);
    }
  });
});

describe("Heute property: never empty while the plan expects progress", () => {
  it("holds over seeded random modules for every week of the plan", () => {
    let checked = 0;
    for (let n = 0; n < 200; n++) {
      let k = 0;
      const r = () => seededUnit(`today:${n}:${k++}`);
      const int = (min: number, max: number) => min + Math.floor(r() * (max - min + 1));
      const start = addDays("2026-10-12", int(0, 6));
      const target = addDays(start, int(14, 100));
      const weights = Array.from({ length: int(1, 12) }, () => int(1, 120));
      const shares = weights.map(() => [0, 0, 0, 0.25, 0.5, 1][int(0, 5)]!);
      const factors: Record<IsoDate, number> = {};
      for (let w = 0; w < 16; w++) if (r() < 0.25) factors[addDays(mondayOf(start), 7 * w)] = [0, 0.5][int(0, 1)]!;
      const budget = int(15, 240);
      const weeksCount = plan({ chapters: weights.map((weight) => ({ weight, share: 0, deadline: null })), start, target, today: start, breaks: [], daysOff: [] }).weeks.length;
      for (let w = 0; w < weeksCount; w++) {
        const day = addDays(start, 7 * w + int(0, 6));
        const p = plan({ chapters: weights.map((weight, i) => ({ weight, share: shares[i]!, deadline: null })), start, target, today: day, breaks: [], daysOff: [], factors });
        const current = p.weeks.findIndex((x) => x.monday <= day && day <= addDays(x.monday, 6));
        if (current < 0 || p.weeks[current]!.target <= p.done + 1e-6) continue;
        const m: TodayModule = {
          moduleCode: "X100", preLearn: true, classSoon: false, plan: p,
          chapters: weights.map((weight, i) => ({ key: `k${i}`, weight, share: shares[i]!, available: true, reached: true, minutes: Math.max(15, weight * 2), parts: [] })),
        };
        const picked = fillToday(todayCandidates([m], [], day), budget);
        expect(picked.some((x) => x.kind === "chapter"), `case ${n} week ${w}`).toBe(true);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(300);
  });
});
