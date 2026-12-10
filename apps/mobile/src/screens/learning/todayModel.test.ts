import { describe, expect, it } from "vitest";
import { DEFAULT_PLAN_SETTINGS, type ChapterPick, type SemesterChart, type TodayPick } from "@studium-autopilot/core";
import type { PlanChapter, PlanSnapshot } from "../../services/planView";
import { cardsTile, learningTile, todayProgress, todayRest, todayRows } from "./todayModel";

const today = "2026-11-10";
const flags = { overdue: false, pastDue: false, notAvailable: false, lecture: null, interimTest: null, estimated: false };
const chapter = (number: string, title: string, parts: string[] = []): PlanChapter => ({
  key: `E101:WS 2026/27:${number}`,
  number,
  title,
  share: 0,
  ticked: false,
  due: "2026-11-15",
  minutes: 120,
  flags,
  url: null,
  lectureDate: null,
  interimTestDate: null,
  parts: parts.map((n) => ({ key: `E101:WS 2026/27:${number}/${n}`, number: n, title: `Teil ${n}`, done: false, ticked: false })),
});
const pick = (c: PlanChapter, over: Partial<ChapterPick> = {}): ChapterPick => ({
  kind: "chapter",
  id: `c|${c.key}`,
  moduleCode: "E101",
  index: 0,
  key: c.key,
  rank: 3,
  due: "2026-11-15",
  from: 0,
  to: 1,
  parts: [],
  minutes: 60,
  overdue: false,
  ...over,
});
const plan = (todayPicks: TodayPick[], done: TodayPick[] = []): PlanSnapshot => ({
  modules: [
    {
      moduleCode: "E101",
      semester: "WS 2026/27",
      status: { kind: "onTrack", count: 0, thisWeek: [] },
      understood: 0,
      target: "2027-01-17",
      exam: "2027-02-01",
      examEstimated: true,
      source: "",
      provisional: false,
      pastExams: null,
      timeByPastExams: false,
      weeks: [],
      currentWeek: 0,
      chapters: [one, two],
      chart: null,
      own: false,
      since: null,
      central: true,
      ownStored: false,
      askSwitch: false,
    },
  ],
  chart: null,
  today: todayPicks,
  done,
  minutes: 120,
  spent: done.reduce((sum, p) => sum + p.minutes, 0),
  settings: DEFAULT_PLAN_SETTINGS,
  askStart: null,
  lists: { central: [], own: [] },
});
const one = chapter("1", "Die Wirtschaft", ["1.1", "1.2", "1.3", "1.4"]);
const two = chapter("2", "Märkte");
const todo: TodayPick = { kind: "todo", id: "t|a", todoId: "a", rank: 1, due: "2026-11-11", minutes: 30 };

describe("Heute rows", () => {
  it("say which sub-chapters, which part or how long, and keep a checked row in its place", () => {
    const sub = pick(one, { rank: 0, overdue: true, parts: one.parts.slice(1, 4).map((p) => p.key), minutes: 90 });
    const part = pick(two, { id: "c|two", part: 120, minutes: 45 });
    const rows = todayRows(plan([part], [sub, todo]), [{ id: "a", text: "Übung 2 abgeben", done: true }], today);
    expect(rows.map((r) => [r.title, r.meta, r.done])).toEqual([
      ["1 Die Wirtschaft", "Unterkapitel 1.2–1.4 · 1 Std. 30 Min. · bis So 15.11.", true],
      ["Übung 2 abgeben", "30 Min. · fällig Mi 11.11.", true],
      ["2 Märkte", "heute 45 Min. von 2 Std. · bis So 15.11.", false],
    ]);
    expect(rows[0]!.overdue).toBe(false);
  });

  it("tag a chapter \"überfällig\" only when it fell due before this week, as the headline counts it", () => {
    // Review o4 #7: the plan expected part of chapter 2 by last week (the pick is behind), but it is due on Sunday: Heute tagged
    // it while the headline counted one chapter. Now it says when it is due.
    const late = { ...one, flags: { ...flags, overdue: true } };
    const behind = pick(two, { id: "c|two", rank: 0, overdue: true, part: 120, minutes: 45 });
    const overdue = pick(late, { rank: 0, overdue: true, parts: [late.parts[0]!.key], minutes: 30 });
    const snapshot = plan([overdue, behind]);
    const rows = todayRows({ ...snapshot, modules: [{ ...snapshot.modules[0]!, chapters: [late, two] }] }, [], today);
    expect(rows.map((r) => [r.title, r.overdue, r.meta])).toEqual([
      ["1 Die Wirtschaft", true, "Unterkapitel 1.1 · 30 Min."],
      ["2 Märkte", false, "heute 45 Min. von 2 Std. · bis So 15.11."],
    ]);
    // Ticked today, a chapter still not understood stays overdue, so the row keeps its tag; understood, it loses it.
    const ticked = todayRows({ ...snapshot, done: [overdue], today: [], modules: [{ ...snapshot.modules[0]!, chapters: [{ ...late, share: 0.25 }, two] }] }, [], today);
    expect(ticked.map((r) => [r.done, r.overdue])).toEqual([[true, true]]);
    const whole = todayRows({ ...snapshot, done: [overdue], today: [], modules: [{ ...snapshot.modules[0]!, chapters: [{ ...late, share: 1 }, two] }] }, [], today);
    expect(whole[0]!.overdue).toBe(false);
  });

  // Mapping, 17.11.: ticking "II Finanzbuchhaltung · überfällig · Unterkapitel 3–5" understood the chapter, and the row read
  // "Unterkapitel 3–5 · 1 Std. 50 Min. · bis So 08.11.", a date gone by.
  it("never say a due date gone by: not once an overdue chapter is ticked understood, nor for one the lecture hasn't reached", () => {
    const late = { ...one, due: "2026-11-08", share: 1, flags: { ...flags, overdue: true } };
    const ticked = pick(late, { rank: 0, overdue: true, due: "2026-11-08", parts: late.parts.slice(2).map((p) => p.key), minutes: 110 });
    const waiting = { ...two, due: "2026-11-08", flags: { ...flags, pastDue: true, lecture: "before" as const } };
    const early = pick(waiting, { id: "c|two", due: "2026-11-08", minutes: 45 });
    const snapshot = plan([early], [ticked]);
    const rows = todayRows({ ...snapshot, modules: [{ ...snapshot.modules[0]!, chapters: [late, waiting] }] }, [], today);
    expect(rows.map((r) => [r.title, r.done, r.overdue, r.meta])).toEqual([
      ["1 Die Wirtschaft", true, false, "Unterkapitel 1.3–1.4 · 1 Std. 50 Min."],
      ["2 Märkte", false, false, "45 Min."],
    ]);
  });

  it("say what is done of today's time, and when the day is done", () => {
    const a = pick(two);
    expect(todayProgress(plan([a]))).toEqual({ text: "noch nichts abgehakt", done: false });
    expect(todayProgress(plan([a], [todo]))).toEqual({ text: "30 Min. geschafft", done: false });
    expect(todayProgress(plan([], [todo, a]))).toEqual({ text: "Für heute geschafft", done: true });
    expect(todayProgress(plan([]))).toEqual({ text: "nichts eingeplant", done: false });
  });

  it("give Heute's tile the Lernplan's state: open chapters win over cards, the day is done only when nothing is open", () => {
    const a = pick(two, { minutes: 130 });
    expect(learningTile(plan([a]), 0)).toEqual({ value: "2 Std. 10 Min.", sub: "noch nichts abgehakt" });
    expect(learningTile(plan([a], [todo]), 12)).toEqual({ value: "2 Std. 10 Min.", sub: "30 Min. geschafft · 12 Karten" });
    // Cards still due: the day isn't done, whatever the chapters say.
    expect(learningTile(plan([], [todo]), 2)).toEqual({ value: "2 Karten", sub: "30 Min. abgehakt" });
    expect(learningTile(plan([]), 3)).toEqual({ value: "3 Karten" });
    expect(learningTile(plan([], [todo]), 0)).toEqual({ value: "geschafft", sub: "30 Min. abgehakt" });
    expect(learningTile(plan([]), 0)).toEqual({ value: "nichts eingeplant" });
  });
});

describe("Heute's rest of the week", () => {
  // KW 46 (09.11.): 1 and 2 fell due before it (2 understood), 3 to 5 are due on Sunday (4 understood), 6 is due a week later
  // and worked on this week.
  const dues = ["2026-11-01", "2026-11-08", "2026-11-15", "2026-11-15", "2026-11-15", "2026-11-22"];
  const chapters = dues.map((due, i): PlanChapter => ({
    ...chapter(String(i + 1), `Kapitel ${i + 1}`),
    due,
    minutes: 60,
    share: i === 1 || i === 3 ? 1 : 0,
    flags: { ...flags, overdue: i < 2 },
  }));
  const chart: SemesterChart = {
    start: "2026-11-02",
    days: 14,
    weeks: [
      { monday: "2026-11-02", minutes: 50, modules: [{ moduleCode: "E101", understood: 0, open: 50, overdue: 0, chapters: [0, 1] }] },
      { monday: "2026-11-09", minutes: 200, modules: [{ moduleCode: "E101", understood: 0, open: 200, overdue: 50, chapters: [2, 3, 4, 5] }] },
    ],
    maxMinutes: 200,
    currentWeek: 1,
    today: 0.6,
    months: [],
    breaks: [],
    lanes: [],
    understood: 0.3,
    expected: 0.4,
  };
  const snapshot = (picks: TodayPick[], done: TodayPick[] = []): PlanSnapshot => {
    const base = plan(picks, done);
    return { ...base, chart, modules: [{ ...base.modules[0]!, weeks: [{ monday: "2026-11-09", factor: 1, chapters: [2, 3, 4] }], chapters }] };
  };
  const shown = (picks: TodayPick[], done: TodayPick[] = []) =>
    todayRest(snapshot(picks, done)).map((group) => [group.key, group.rows.map((row) => [row.chapter.number, row.later]), group.minutes]);

  it("lists what is still open this week in the Lernplan's groups: the overdue to catch up, then what is due or worked on", () => {
    expect(shown([])).toEqual([
      ["late", [["1", false]], 60],
      ["due", [["3", false], ["5", false], ["6", true]], 180],
    ]);
  });

  it("never lists a chapter today's rows hold, ticked or open, nor the rest of one today covers in part", () => {
    // Review o5: the column was to fill with what comes next, never with a chapter twice. 5 is due on Sunday and today covers
    // 40 % of it: its row says "heute … von …", the Lernplan's "Rest nach heute" stays on the Lernplan.
    const first = pick(chapters[0]!, { key: chapters[0]!.key, index: 0 });
    const fifth = pick(chapters[4]!, { id: "c|5", key: chapters[4]!.key, index: 4, to: 0.4, part: 50 });
    const third = pick(chapters[2]!, { id: "c|3", key: chapters[2]!.key, index: 2 });
    expect(shown([first, fifth], [third])).toEqual([["due", [["6", true]], 60]]);
  });

  it("is empty without a semester chart", () => {
    expect(todayRest(plan([]))).toEqual([]);
  });
});

describe("cardsTile", () => {
  it("counts the cards due, or says there are none", () => {
    expect(cardsTile(0)).toEqual({ value: "keine", sub: "fällig" });
    expect(cardsTile(1)).toEqual({ value: "1 Karte", sub: "fällig" });
    expect(cardsTile(12)).toEqual({ value: "12 Karten", sub: "fällig" });
  });
});
