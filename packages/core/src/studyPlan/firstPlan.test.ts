/** A plan that starts from what the student knows already: the chapters known before it, the hours a week, the lecture weeks. */
import { describe, expect, it } from "vitest";
import type { IsoDate } from "../time/isoDate";
import { semesterChart } from "./chart";
import { weeklyPace } from "./pace";
import { lectureStand } from "./lecture";
import { lectureWeekOf, lectureWeekTitle } from "./lectureWeek";
import { buildModulePlan } from "./modulePlan";
import { draftChapters, ownChapterList } from "./ownList";
import { plan } from "./plan";
import { normalizePlanSettings } from "./settings";
import { lectureWeekSuggestion, suggestChapterLists } from "./suggest";

const base = {
  start: "2026-11-02" as IsoDate,
  target: "2026-11-29" as IsoDate,
  today: "2026-11-02" as IsoDate,
  breaks: [],
  daysOff: [],
};
const chapters = (known: number, open: number) =>
  Array.from({ length: known + open }, (_, i) => ({
    weight: 1,
    share: i < known ? 1 : 0,
    deadline: null,
    ...(i < known ? { known: true } : {}),
  }));

describe("chapters known before the plan began", () => {
  it("take no week: the others spread from the first week on instead of piling up behind them", () => {
    const p = plan({ ...base, chapters: chapters(4, 4) });
    expect(p.due.slice(4)).toEqual(["2026-11-08", "2026-11-15", "2026-11-22", "2026-11-29"]);
    expect(p.due.slice(0, 4)).toEqual(Array(4).fill("2026-11-01"));
    expect(p.base).toBe(4);
    expect(p.weeks.map((week) => week.target)).toEqual([5, 6, 7, 8]);
  });

  it("change nothing where there are none, and leave no work where all are", () => {
    const p = plan({ ...base, chapters: chapters(0, 4) });
    expect([p.base, p.due]).toEqual([0, ["2026-11-08", "2026-11-15", "2026-11-22", "2026-11-29"]]);
    const all = plan({ ...base, chapters: chapters(3, 0) });
    expect([all.base, all.weeks.at(-1)?.target]).toEqual([3, 3]);
  });

  it("are no progress of the plan on the chart, also between two chapters still to learn", () => {
    const between = [0, 1, 0].map((share) => ({ weight: 1, share, deadline: null, known: share === 1 }));
    const p = plan({ ...base, target: "2026-11-15", chapters: between });
    const module = {
      moduleCode: "S100",
      ects: 5,
      plan: p,
      chapters: between.map((c) => ({ ...c, minutes: 60, late: true })),
      target: "2026-11-15" as IsoDate,
      exam: "2026-12-14" as IsoDate,
      interimTests: [],
      behind: false,
    };
    const lane = semesterChart([module], [], "2026-11-02")!.lanes[0]!;
    expect([lane.start, lane.progress], "nothing learned since the plan began").toEqual([0, 0]);
    const nextWeek = semesterChart([module], [], "2026-11-09")!.lanes[0]!;
    // The known third, the first week's third, and half a day of the second week's.
    expect(nextWeek.expected).toBeCloseTo((2 + 0.5 / 7) / 3);
  });
});

describe("weeklyPace", () => {
  const pace = (minutes: number[], over: object = {}) =>
    weeklyPace({
      modules: minutes.map((m) => ({ minutes: m, exam: "2026-12-14" as IsoDate })),
      start: "2026-11-02",
      share: 0.7,
      breaks: [],
      daysOff: [],
      ...over,
    });
  it("adds the modules up over the weeks to their targets, and says by when", () => {
    const one = pace([600])!;
    expect(pace([600, 600])!.minutes).toBeCloseTo(2 * one.minutes);
    expect(one.until! > "2026-11-02" && one.until! < "2026-12-14").toBe(true);
    expect(pace([600, 0])).toEqual(one);
  });
  it("asks more of the other weeks when one is off, and nothing when all is understood", () => {
    expect(pace([600], { factors: { "2026-11-09": 0 } })!.minutes).toBeGreaterThan(pace([600])!.minutes);
    expect(pace([0])).toBeNull();
  });
  it("has all of it now when the exam is days away", () => {
    const soon = pace([600], { modules: [{ minutes: 600, exam: "2026-11-03" }] })!;
    expect(Number.isFinite(soon.minutes) && soon.minutes >= 600).toBe(true);
    expect(soon.until, "no day before the plan's first one").toBeNull();
  });
});

describe("the lecture's weeks as chapters", () => {
  const days: IsoDate[] = ["2026-10-14", "2026-10-12", "2026-10-19", "2026-10-26"];
  it("make one a week by its Monday, an hour per lecture", () => {
    const suggestion = lectureWeekSuggestion(days)!;
    expect(suggestion.chapters.map((c) => [c.number, c.title, c.minutes])).toEqual([
      ["1", "Vorlesung ab 12.10.", 120],
      ["2", "Vorlesung ab 19.10.", 60],
      ["3", "Vorlesung ab 26.10.", 60],
    ]);
    expect(suggestion.weekly).toEqual(["2026-10-12", "2026-10-19", "2026-10-26"]);
    expect(lectureWeekSuggestion(days.slice(0, 2)), "too few to say anything").toBeNull();
  });
  it("say their week in the title, across the turn of the year, and nothing else does", () => {
    for (const monday of ["2026-10-12", "2026-12-28", "2027-01-11"] as IsoDate[])
      expect(lectureWeekOf(lectureWeekTitle(monday), "WS 2026/27")).toBe(monday);
    expect(lectureWeekOf("Vorlesung ab 29.03.", "SS 2027"), "a week that began before the semester").toBe("2027-03-29");
    for (const title of ["Vorlesung ab 12.10. Märkte", "Märkte", "Vorlesung ab 31.02."])
      expect(lectureWeekOf(title, "WS 2026/27")).toBeNull();
  });
  it("are planned only once held, also for a student who learns ahead", () => {
    let id = 0;
    const chapters = draftChapters(
      [],
      lectureWeekSuggestion(["2026-12-14", "2027-01-11", "2027-01-18"])!.chapters,
      () => `k${++id}`,
    );
    const list = ownChapterList({
      moduleCode: "E210",
      semester: "WS 2026/27",
      chapters,
      source: "",
      since: "2026-12-28",
      active: true,
      kept: false,
    });
    const built = buildModulePlan({
      list,
      done: new Set(),
      lectureStart: "2026-10-12",
      lectureEnd: "2027-02-05",
      since: "2026-12-28",
      exam: "2027-02-20",
      share: 0.6,
      preLearn: true,
      timePerChapter: false,
      breaks: [],
      daysOff: [],
      today: "2026-12-29",
    });
    expect(built.available).toEqual([true, false, false]);
    expect(built.due[1]! >= "2027-01-24" && built.due[2]! >= "2027-01-31", built.due.join()).toBe(true);
  });
  it("leave the topics beside them as they are: there at once, due when the plan says", () => {
    const mixed = (middle: string, today: IsoDate, preLearn: boolean) => {
      const drafts = ["Spiele", middle, "Auktionen"].map((title) => ({
        number: null,
        title,
        pages: null,
        minutes: 60,
        parts: [],
      }));
      let id = 0;
      const chapters = draftChapters([], drafts, () => `k${++id}`);
      const own = {
        moduleCode: "E210",
        semester: "WS 2026/27" as const,
        chapters,
        source: "",
        active: true,
        kept: false,
      };
      return buildModulePlan({
        list: ownChapterList({ ...own, since: "2026-12-28" }),
        done: new Set(),
        lectureStart: "2026-10-12",
        lectureEnd: "2027-02-05",
        since: "2026-12-28",
        exam: "2027-02-20",
        share: 0.6,
        preLearn,
        timePerChapter: false,
        breaks: [],
        daysOff: [],
        today,
      });
    };
    const week = "Vorlesung ab 11.01.";
    expect(mixed(week, "2027-01-04", false).reached).toEqual([true, false, true]);
    expect(mixed(week, "2027-01-25", false).reached).toEqual([true, true, true]);
    const [withWeek, topics] = [mixed(week, "2026-12-29", true), mixed("Märkte", "2026-12-29", true)];
    expect([withWeek.due[0], withWeek.due[2]]).toEqual([topics.due[0], topics.due[2]]);
    expect(withWeek.due[1]! >= "2027-01-24", "the lecture's own week waits for it").toBe(true);
    expect(withWeek.estimated).toEqual([false, false, false]);
  });
  it("come last: any outline of the module is better", () => {
    const sessions = ["Märkte", "Monopol", "Oligopol"].map((topic, i) => ({ date: `2026-10-1${i}`, topic }));
    const found = suggestChapterLists({ contents: [], tables: [], files: [], sessions, lectures: days });
    expect(found.length).toBeGreaterThan(1);
    expect(found.at(-1)?.weekly).toBeDefined();
    expect(found[0]?.weekly).toBeUndefined();
  });
});

describe("lectureStand", () => {
  const list = (...dates: (IsoDate | null)[]) => dates.map((lectureDate) => ({ weight: 1, lectureDate }));
  const at = (chapters: ReturnType<typeof list>, today: IsoDate) =>
    lectureStand(chapters, "2026-10-12", "2027-02-05", today);
  const none = list(null, null, null, null);
  it("goes by the chapters' dates, and past them by the weeks gone, saying so", () => {
    expect(at(list("2026-10-13", "2026-10-20", "2026-11-24"), "2026-11-10")).toEqual({ count: 2, estimated: false });
    const half = at(none, "2026-12-14");
    expect(half.estimated).toBe(true);
    expect(half.count).toBeGreaterThan(1);
    expect(half.count).toBeLessThan(4);
  });
  it("counts a chapter the lecture skipped with the next one that has a date", () => {
    expect(at(list(null, "2026-11-03"), "2026-11-04")).toEqual({ count: 2, estimated: false });
    expect(at(list(null, "2026-11-03"), "2026-11-02")).toEqual({ count: 0, estimated: false });
  });
  it("is nothing before the lectures and everything after them", () => {
    expect(at(none, "2026-10-01")).toEqual({ count: 0, estimated: false });
    expect(at(none, "2027-02-06")).toEqual({ count: 4, estimated: false });
  });
});

it("keeps when the setup was answered, and an older answer without it", () => {
  const start = (value: object) => normalizePlanSettings({ start: { semester: "WS 2026/27", ...value } }).start;
  expect(start({ from: "2026-12-30", at: 5 })).toEqual({ semester: "WS 2026/27", from: "2026-12-28", at: 5 });
  expect(start({ from: null })).toEqual({ semester: "WS 2026/27", from: null });
  expect(start({ from: null, at: "gestern" })).toEqual({ semester: "WS 2026/27", from: null });
  expect(start({ from: null, known: ["a", 5] })).toEqual({ semester: "WS 2026/27", from: null, known: ["a"] });
  expect(start({ from: null, known: "a" })).toEqual({ semester: "WS 2026/27", from: null });
});
