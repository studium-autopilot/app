import { describe, expect, it } from "vitest";
import type { PlanChapter, PlanModule } from "../../services/planView";
import { chapterMeta, planSections, weekFactorsWith } from "./modulePlanModel";

const today = "2026-11-10";
const flags = { overdue: false, pastDue: false, notAvailable: false, lecture: null, interimTest: null, estimated: false };
const chapter = (number: string, share: number, over: Partial<PlanChapter["flags"]> = {}): PlanChapter => ({
  key: `B110:WS 2026/27:${number}`,
  number,
  title: `Kapitel ${number}`,
  share,
  ticked: false,
  due: "2026-11-15",
  minutes: 80,
  flags: { ...flags, ...over },
  url: null,
  lectureDate: null,
  interimTestDate: null,
  parts: [],
});
// Weeks from Mon 19.10.; this week is the fourth (9.11.).
const module = (shares: number[], factors: number[] = []): PlanModule => ({
  moduleCode: "B110",
  semester: "WS 2026/27",
  status: { kind: "onTrack", count: 0, thisWeek: [] },
  understood: 0,
  target: "2027-01-17",
  exam: "2027-02-01",
  examEstimated: false,
  source: "Folien 00, S. 3",
  provisional: false,
  pastExams: null,
  timeByPastExams: false,
  weeks: ["2026-10-19", "2026-10-26", "2026-11-02", "2026-11-09", "2026-11-16", "2026-11-23"].map((monday, i) => ({
    monday,
    factor: factors[i] ?? 1,
    chapters: [[0], [1], [2], [3], [], []][i]!,
  })),
  currentWeek: 3,
  chapters: shares.map((share, i) => chapter(String(i + 1), share)),
  chart: null,
  own: false,
  since: null,
  central: true,
  ownStored: false,
  askSwitch: false,
});
const shape = (m: PlanModule, unfolded = false) =>
  planSections(m, today, unfolded).map((s) => (s.kind === "past" ? `past ${s.weeks}/${s.chapters}` : `${s.monday}${s.current ? " now" : ""}${s.past ? " past" : ""}`));

describe("module plan weeks", () => {
  it("fold past weeks with everything understood; keep a past week with an open chapter; skip empty later weeks", () => {
    expect(shape(module([1, 1, 0.5, 0]))).toEqual(["past 2/2", "2026-11-02 past", "2026-11-09 now"]);
    expect(shape(module([1, 1, 0.5, 0]), true)).toEqual(["2026-10-19 past", "2026-10-26 past", "2026-11-02 past", "2026-11-09 now"]);
  });

  it("show a later week with less time even without chapters, so it can be set back", () => {
    expect(shape(module([1, 1, 1, 0], [1, 1, 1, 1, 1, 0]))).toEqual(["past 3/3", "2026-11-09 now", "2026-11-23"]);
    expect(planSections(module([1, 1, 1, 0]), today, false)[1]).toMatchObject({ label: "Diese Woche · 09.–15.11." });
  });
});

describe("chapter meta", () => {
  it("says the time, what is understood and why it is (not) due; nothing but the time once understood", () => {
    expect(chapterMeta(chapter("2", 0.5, { overdue: true }), today)).toBe("1 Std. 20 Min. · 50 % verstanden");
    expect(chapterMeta(chapter("3", 0, { notAvailable: true, interimTest: "2026-11-27", estimated: true }), today)).toBe(
      "1 Std. 20 Min. · Folien fehlen noch · Zwischentest Fr 27.11. · geschätzt",
    );
    expect(chapterMeta(chapter("4", 1, { overdue: true }), today)).toBe("1 Std. 20 Min.");
  });
});

describe("weekFactorsWith", () => {
  it("sets a week's time from the menu's key, the full time leaving no entry", () => {
    expect(weekFactorsWith({}, "2026-11-16", "0.5")).toEqual({ "2026-11-16": 0.5 });
    expect(weekFactorsWith({ "2026-11-16": 0.5, "2026-11-23": 0 }, "2026-11-16", "1")).toEqual({ "2026-11-23": 0 });
    expect(weekFactorsWith({ "2026-11-16": 0.5 }, "2026-11-16", "0")).toEqual({ "2026-11-16": 0 });
  });
});
