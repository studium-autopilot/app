import { describe, expect, it } from "vitest";
import type { IsoDate, PlanStatusKind, SemesterChart } from "@studium-autopilot/core";
import type { PlanChapter, PlanModule } from "../../services/planView";
import { catchUpChapters, chapterCells, chapterCounts, chaptersNow, heldToday, nextChapters, overdueModules, restLine, restOfWeek, restSummary, standing, understoodOf, weekChapters, weekReadout } from "./planChartModel";
import { planWeeks } from "./planWeeksModel";

const today = "2026-11-10";
const flags = { overdue: false, pastDue: false, notAvailable: false, lecture: null, interimTest: null, estimated: false };
const chapter = (number: string): PlanChapter => ({
  key: `S100:WS 2026/27:${number}`,
  number,
  title: `Kapitel ${number}`,
  share: 0,
  ticked: false,
  due: "2026-11-15",
  minutes: 60,
  flags,
  url: null,
  lectureDate: null,
  interimTestDate: null,
  parts: [],
});
// When behind or in preparation, the first `count` chapters are overdue, as the plan's flags mark them.
const module = (moduleCode: string, kind: PlanStatusKind, count: number, understood = 0.5): PlanModule => ({
  moduleCode,
  semester: "WS 2026/27",
  status: { kind, count, thisWeek: [] },
  understood,
  target: "2027-01-17",
  exam: "2027-02-01",
  examEstimated: false,
  source: "",
  provisional: false,
  pastExams: null,
  timeByPastExams: false,
  weeks: [],
  currentWeek: 0,
  chapters: ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11"].slice(0, Math.max(3, count)).map((n, i) => ({
    ...chapter(n),
    key: `${moduleCode}:WS 2026/27:${n}`,
    due: `2026-11-0${1 + (i % 8)}`,
    flags: { ...flags, overdue: (kind === "behind" || kind === "preparation") && i < count },
  })),
  chart: null,
  own: false,
  since: null,
  central: true,
  ownStored: false,
  askSwitch: false,
});
const chart: SemesterChart = {
  start: "2026-11-02",
  days: 14,
  weeks: [
    { monday: "2026-11-02", minutes: 90, modules: [{ moduleCode: "B110", understood: 0, open: 0, overdue: 90, chapters: [0] }] },
    {
      monday: "2026-11-09",
      minutes: 150,
      modules: [
        { moduleCode: "S100", understood: 30, open: 60, overdue: 0, chapters: [0, 1] },
        { moduleCode: "B110", understood: 0, open: 60, overdue: 0, chapters: [2] },
      ],
    },
  ],
  maxMinutes: 150,
  currentWeek: 1,
  today: 0.6,
  months: [],
  breaks: [],
  lanes: [],
  understood: 0.3,
  expected: 0.4,
};

/** A module whose chapters `due` fall due in the week of 09.11. */
const dueThisWeek = (m: PlanModule, due: number[]): PlanModule => ({ ...m, weeks: [{ monday: "2026-11-09", factor: 1, chapters: due }] });

describe("weekReadout", () => {
  it("names the week, its hours, what is understood, the overdue work to catch up in it, and the chapters per module", () => {
    const modules = [dueThisWeek(module("S100", "onTrack", 0), [0, 1]), dueThisWeek(module("B110", "behind", 1), [2])];
    expect(weekReadout(planWeeks(chart, overdueModules(modules), today)!, 0, modules, today)).toEqual({
      title: "Diese Woche · KW 46 · 09.–15.11.",
      value: "2 Std. 30 Min. geplant",
      understood: "30 Min. verstanden",
      catchUp: "1 Std. 30 Min. nachholen",
      chapters: "S100 1, 2 · B110 3",
    });
    // Nothing overdue, nothing to catch up.
    const alone = [dueThisWeek(module("S100", "onTrack", 0), [0, 1])];
    expect(weekReadout(planWeeks(chart, overdueModules(alone), today)!, 0, modules, today).catchUp).toBeNull();
    // On a module's own plan: "Kapitel 1, 2", not the code its title already names.
    expect(weekReadout(planWeeks(chart, overdueModules(alone), today)!, 0, alone, today).chapters).toBe("Kapitel 1, 2");
  });

  it("names the chapters due in the week, as the module's weeks list them, not those the hours work on", () => {
    // The chart works on S100's chapters 1 and 2 in KW 46, but chapter 2 is due in KW 47 (review o2 #10: the line said
    // "Kapitel 2" over a list that had it a week later).
    const s100 = { ...module("S100", "onTrack", 0), weeks: [{ monday: "2026-11-09" as const, factor: 1, chapters: [0] }, { monday: "2026-11-16" as const, factor: 1, chapters: [1] }] };
    expect(weekReadout(planWeeks(chart, overdueModules([s100]), today)!, 0, [s100], today).chapters).toBe("Kapitel 1");
    // A week with hours but nothing due names no chapter.
    expect(weekReadout(planWeeks(chart, overdueModules([s100]), today)!, 0, [{ ...s100, weeks: [] }], today).chapters).toBe("");
  });

  it("says a week after the last chapter is exam preparation, an empty one before it that nothing is planned", () => {
    const empty = (monday: IsoDate) => ({ monday, minutes: 0, modules: [] });
    const long = { ...chart, days: 35, weeks: [...chart.weeks, empty("2026-11-16"), empty("2026-11-23"), empty("2026-11-30")] };
    const alone = [module("S100", "onTrack", 0)];
    const weeks = planWeeks(long, overdueModules(alone), today)!;
    expect([1, 2, 3].map((i) => weekReadout(weeks, i, alone, today).value)).toEqual(["Prüfungsvorbereitung", "Prüfungsvorbereitung", "Prüfungsvorbereitung"]);
    const gap = { ...long, weeks: [...long.weeks.slice(0, 3), { ...chart.weeks[1]!, monday: "2026-11-23" }, long.weeks[4]!] };
    expect(weekReadout(planWeeks(gap, overdueModules(alone), today)!, 1, alone, today).value).toBe("nichts geplant");
  });
});

describe("weekChapters", () => {
  it("lists the catch-up first, then what is due in the week, then what its hours work on that falls due later, each once", () => {
    // In KW 46 the chart works on S100's chapters 1 and 2 and B110's 3; S100 1 is due that Sunday, S100 2 a week later, B110 3
    // the week before (overdue, in the catch-up).
    const s100 = {
      ...module("S100", "onTrack", 0),
      weeks: [{ monday: "2026-11-09" as const, factor: 1, chapters: [0] }],
      chapters: ["1", "2", "3"].map((n, i) => ({ ...chapter(n), key: `S100:${n}`, due: ["2026-11-15", "2026-11-22", "2026-11-29"][i]! })),
    };
    const b110 = { ...module("B110", "behind", 1), chapters: ["1", "2", "3"].map((n) => ({ ...chapter(n), key: `B110:${n}`, due: "2026-11-08" })) };
    expect(weekChapters([s100, b110], chart, 1, [{ moduleCode: "B110", chapter: 2 }])).toEqual([
      { moduleCode: "B110", chapter: 2, later: false },
      { moduleCode: "S100", chapter: 0, later: false },
      { moduleCode: "S100", chapter: 1, later: true },
    ]);
    // A week the chart doesn't have holds nothing.
    expect(weekChapters([s100], chart, 5, [])).toEqual([]);
  });
});

describe("restOfWeek", () => {
  // In KW 46 S100 1 is due that Sunday and S100 2 a week later (the week works on it). B110 1 and 3 are overdue (due 01.11. and
  // 08.11.), B110 2 is past due but ticked.
  const s100 = {
    ...module("S100", "onTrack", 0),
    weeks: [{ monday: "2026-11-09" as const, factor: 1, chapters: [0] }],
    chapters: ["1", "2", "3"].map((n, i) => ({ ...chapter(n), key: `S100:${n}`, due: ["2026-11-15", "2026-11-22", "2026-11-29"][i]! })),
  };
  const b110 = {
    ...module("B110", "behind", 2),
    chapters: ["1", "2", "3"].map((n, i) => ({
      ...chapter(n),
      key: `B110:${n}`,
      due: ["2026-11-08", "2026-11-01", "2026-11-01"][i]!,
      share: i === 1 ? 1 : 0,
      flags: { ...flags, overdue: true },
    })),
  };
  const pick = (key: string, moduleCode: string, index: number, to = 1) =>
    ({ kind: "chapter", id: `c|${key}`, rank: 0, due: "2026-11-15", minutes: 60, moduleCode, index, key, from: 0, to, parts: [], overdue: false }) as const;

  it("lists every overdue chapter first in the order they fell due, then this week's, without what today's rows hold", () => {
    expect(restOfWeek([s100, b110], chart, [])).toEqual([
      { moduleCode: "B110", chapter: 2, later: false },
      { moduleCode: "B110", chapter: 0, later: false },
      { moduleCode: "S100", chapter: 0, later: false },
      { moduleCode: "S100", chapter: 1, later: true },
    ]);
    // Today holds B110 3 (open) and S100 1 (ticked today): neither stands twice.
    expect(restOfWeek([s100, b110], chart, [pick("B110:3", "B110", 2), pick("S100:1", "S100", 0)])).toEqual([
      { moduleCode: "B110", chapter: 0, later: false },
      { moduleCode: "S100", chapter: 1, later: true },
    ]);
  });

  it("keeps the rest of a chapter due this week that today covers in part, and leaves one due later to its week", () => {
    // S100 1 is due on Sunday: what today leaves of it is still this week's.
    expect(restOfWeek([s100], chart, [pick("S100:1", "S100", 0, 0.4)])).toEqual([
      { moduleCode: "S100", chapter: 0, later: false, after: 0.4 },
      { moduleCode: "S100", chapter: 1, later: true },
    ]);
    // Review o4 #7: S100 2 (due a week later) stood in Heute with today's part and again under "Noch diese Woche".
    expect(restOfWeek([s100], chart, [pick("S100:2", "S100", 1, 0.3)])).toEqual([{ moduleCode: "S100", chapter: 0, later: false }]);
  });

  it("keeps an overdue chapter ticked while the page is open in its place, so ticking never pulls in another", () => {
    const ticked = { ...b110, chapters: b110.chapters.map((c, i) => (i === 2 ? { ...c, share: 1, ticked: true } : c)) };
    expect(restOfWeek([ticked], chart, []).map((r) => r.chapter)).toEqual([0]);
    expect(restOfWeek([ticked], chart, [], new Set(["B110:3"])).map((r) => r.chapter)).toEqual([2, 0]);
  });

  it("is empty before the plan begins", () => {
    expect(restOfWeek([s100, b110], { ...chart, currentWeek: -1 }, [])).toEqual([]);
  });

  it("sums what is still open of it: chapters, time left after today's rows to the quarter hour, overdue", () => {
    const rows = [
      { chapter: { ...chapter("1"), minutes: 50, flags: { ...flags, overdue: true } } },
      { chapter: { ...chapter("2"), minutes: 45, share: 0.5 } },
      { chapter: { ...chapter("3"), minutes: 60, share: 1, ticked: true } },
    ];
    // 50 + 22.5 = 72.5 minutes, to the quarter hour 75; the ticked chapter counts for nothing.
    expect(restSummary(rows)).toEqual({ open: 2, minutes: 75, overdue: 1 });
    expect(restSummary([rows[2]!])).toEqual({ open: 0, minutes: 0, overdue: 0 });
    // Today's row brings a 120-minute chapter to 0.75: 30 minutes are left, so the group can't say "geschafft".
    expect(restSummary([{ chapter: { ...chapter("4"), minutes: 120 }, after: 0.75 }])).toEqual({ open: 1, minutes: 30, overdue: 0 });
  });

  it("counts per group the open chapters today's rows hold whole, which the group's own rows leave out", () => {
    // Today holds S100 1 (due this week) and B110 3 (overdue) whole, both open, and S100 2, which is due a week later: not this week's.
    const picks = [pick("S100:1", "S100", 0), pick("B110:3", "B110", 2), pick("S100:2", "S100", 1)];
    expect(heldToday([s100, b110], chart, picks)).toEqual({ late: 1, due: 1 });
    // Today's part of a chapter leaves its rest in the group's rows: nothing is held.
    expect(heldToday([s100], chart, [pick("S100:1", "S100", 0, 0.4)])).toEqual({ late: 0, due: 0 });
    // Ticked, it holds nothing open.
    const ticked = { ...s100, chapters: s100.chapters.map((c, i) => (i === 0 ? { ...c, share: 1, ticked: true } : c)) };
    expect(heldToday([ticked], chart, [pick("S100:1", "S100", 0)])).toEqual({ late: 0, due: 0 });
  });

  it("never calls a group geschafft while today's rows still hold one of its chapters (the headline counts it)", () => {
    const done = { chapter: { ...chapter("1"), share: 1, ticked: true } };
    // 03.11. in the demo: B180 II, due this Sunday, stood in Heute alone; the headline said "diese Woche noch 1 Kapitel".
    expect(restLine([done], 1)).toEqual({ text: "1 Kapitel heute", done: false });
    expect(restLine([done], 0)).toEqual({ text: "geschafft", done: true });
    expect(restLine([done, { chapter: { ...chapter("2"), minutes: 45 } }], 1)).toEqual({ text: "1 Kapitel · 45 Min.", done: false });
  });
});

describe("standing", () => {
  it("puts overdue chapters first, then everything understood, then ahead", () => {
    expect(standing([module("S100", "behind", 2), module("B110", "behind", 1), module("E101", "ahead", 4)], chart, today)).toEqual({
      headline: "3 Kapitel überfällig",
      lead: "1 Kapitel mehr je Woche bis So 29.11.",
    });
    expect(standing([module("S100", "done", 0, 1)], chart, today).headline).toBe("Alles verstanden");
    expect(standing([module("S100", "ahead", 1), module("B110", "onTrack", 0)], chart, today).headline).toBe("1 Kapitel Vorsprung");
    expect(standing([module("S100", "onTrack", 0)], { ...chart, currentWeek: -1 }, today)).toEqual({ headline: "Im Plan", lead: null });
    // A module in exam preparation with chapters still overdue counts as its row says ("2 überfällig"), never "Im Plan".
    expect(standing([module("S100", "preparation", 2), module("B110", "onTrack", 0)], chart, today).headline).toBe("2 Kapitel überfällig");
  });

  it("says the way back for up to two chapters behind, else what this week still holds", () => {
    expect(standing([module("S100", "behind", 2)], chart, today).lead).toBe("nachholen bis So 15.11.");
    expect(standing([module("S100", "behind", 11)], chart, today).lead).toBe("4 Kapitel mehr je Woche bis So 29.11.");
    const week = { monday: "2026-11-09" as const, factor: 1, chapters: [0, 1] };
    const withWeek = (shares: number[]): PlanModule => ({
      ...module("S100", "onTrack", 0),
      weeks: [week],
      chapters: ["1", "2", "3"].map((n, i) => ({ ...chapter(n), share: shares[i] ?? 0 })),
    });
    expect(standing([withWeek([1, 0])], chart, today).lead).toBe("diese Woche noch 1 Kapitel");
    expect(standing([withWeek([1, 1])], chart, today).lead).toBe("diese Woche geschafft");
  });
});

describe("chapter counts and cells", () => {
  const chapters: PlanChapter[] = [
    { ...chapter("1"), share: 1, ticked: true },
    { ...chapter("2"), share: 0.5, flags: { ...flags, overdue: true } },
    { ...chapter("3"), flags: { ...flags, overdue: true } },
    { ...chapter("4"), share: 0.25 },
    chapter("5"),
  ];

  it("counts whole chapters understood and the open ones overdue", () => {
    const counts = chapterCounts(chapters);
    expect(counts).toEqual({ understood: 1, overdue: 2, total: 5 });
    expect(understoodOf(counts)).toBe("1 von 5 Kapiteln verstanden");
    expect(understoodOf({ understood: 0, total: 1 })).toBe("0 von 1 Kapitel verstanden");
  });

  it("draws each chapter in list order as understood, overdue or open, with the share of its ticked sub-chapters", () => {
    expect(chapterCells(chapters).map(({ state, share }) => [state, share])).toEqual([
      ["understood", 1],
      ["overdue", 0.5],
      ["overdue", 0],
      ["open", 0.25],
      ["open", 0],
    ]);
  });
});

describe("catchUpChapters", () => {
  it("splits the overdue chapters over the catch-up weeks in the order they fell due, as the headline counts them", () => {
    const weeks = catchUpChapters([module("S100", "behind", 6), module("B110", "behind", 5)]);
    // Eleven chapters: four, four and three, as "4 Kapitel mehr je Woche".
    expect(weeks.map((w) => w.length)).toEqual([4, 4, 3]);
    // Due 01.11. first: S100 1 and B110 1, then 02.11.
    expect(weeks[0]).toEqual([
      { moduleCode: "S100", chapter: 0 },
      { moduleCode: "B110", chapter: 0 },
      { moduleCode: "S100", chapter: 1 },
      { moduleCode: "B110", chapter: 1 },
    ]);
    expect(catchUpChapters([module("S100", "behind", 2)])).toEqual([
      [
        { moduleCode: "S100", chapter: 0 },
        { moduleCode: "S100", chapter: 1 },
      ],
    ]);
    expect(catchUpChapters([module("S100", "onTrack", 0)])).toEqual([]);
  });
});

describe("chaptersNow", () => {
  it("names the overdue chapters not understood by when they fell due, then this week's open ones, each once", () => {
    const base = module("S110", "behind", 2);
    const plan: PlanModule = {
      ...base,
      chapters: base.chapters.map((c, i) => (i === 0 ? { ...c, due: "2026-11-02" } : i === 1 ? { ...c, due: "2026-11-01" } : c)).concat([
        { ...chapter("4"), due: "2026-11-15" },
        { ...chapter("5"), due: "2026-11-15", share: 1 },
      ]),
      weeks: [{ monday: "2026-11-09", factor: 1, chapters: [0, 3, 4] }],
    };
    expect(chaptersNow(plan, "2026-11-09").map(({ chapter: c, overdue }) => `${c.number}${overdue ? "!" : ""}`)).toEqual(["2!", "1!", "4"]);
    expect(chaptersNow({ ...plan, weeks: [] }, "2026-11-09").map(({ chapter: c }) => c.number)).toEqual(["2", "1"]);
  });
});

describe("nextChapters", () => {
  it("names the open chapters by when they fall due, in list order on one day, leaving out the understood ones", () => {
    const base = module("S100", "ahead", 0);
    const plan: PlanModule = {
      ...base,
      chapters: [
        { ...chapter("1"), due: "2026-11-08", share: 1 },
        { ...chapter("2"), due: "2026-11-29" },
        { ...chapter("3"), due: "2026-11-22" },
        { ...chapter("4"), due: "2026-11-22" },
      ],
    };
    expect(nextChapters(plan, 2).map((c) => c.number)).toEqual(["3", "4"]);
    expect(nextChapters(plan, 5).map((c) => c.number)).toEqual(["3", "4", "2"]);
    expect(nextChapters({ ...plan, chapters: [{ ...chapter("1"), share: 1 }] }, 2)).toEqual([]);
  });
});
