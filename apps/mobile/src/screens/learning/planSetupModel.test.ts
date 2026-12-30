import { publishedCalendar, type ListSuggestion, type ModuleCode, type StudyData } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { EMPTY_PLAN } from "../../services/planView";
import { MONDAY, SUNDAY, testChapter, testModule } from "./planTesting";
import {
  answerAsStored,
  answerOf,
  asksForStand,
  atLecture,
  planStart,
  proposalLine,
  setupModules,
  setupPace,
  sharesOf,
  standLine,
  standOf,
  standsSetBy,
  stepWeek,
  stillProposing,
  weekTimeText,
  type Stands,
} from "./planSetupModel";

const TODAY = "2026-11-16";
const S100 = testModule("S100", [
  testChapter("S100", "1", SUNDAY, { share: 1 }),
  testChapter("S100", "2", SUNDAY),
  testChapter("S100", "3", SUNDAY),
]);
const E210 = { moduleCode: "E210", exam: "2027-02-08", examEstimated: false };
const weeks: ListSuggestion = {
  label: "Vorschlag nach Vorlesungswochen",
  source: "nach Vorlesungswochen",
  chapters: ["2026-11-02", "2026-11-09", MONDAY].map((monday, i) => ({
    number: String(i + 1),
    title: `Vorlesung ab ${monday.slice(8)}.${monday.slice(5, 7)}.`,
    pages: null,
    minutes: 60,
    parts: [],
  })),
  weekly: ["2026-11-02", "2026-11-09", MONDAY],
};
const plan = { modules: [S100], without: [E210], lists: { central: [], own: [] } };
const found = new Map<ModuleCode, readonly ListSuggestion[]>([["E210", [weeks]]]);
const calendar = publishedCalendar();
const modules = setupModules(plan, found, calendar, TODAY);
const [s100, e210] = [modules[0]!, modules[1]!];
const none: Stands = new Map();

describe("when the Lernplan asks where the student stands", () => {
  const open = { ...EMPTY_PLAN, setup: "WS 2026/27" as const, without: [E210] };
  it("asks once a semester, with a module to ask about, once the lists are there", () => {
    expect(asksForStand(open, false)).toBe(true);
    expect(asksForStand(open, true), "the central data is still loading").toBe(false);
    expect(asksForStand({ ...open, without: [] }, false), "no module with an exam").toBe(false);
    expect(asksForStand({ ...open, setup: null }, false), "answered").toBe(false);
  });
});

describe("before the plan is made", () => {
  it("waits until the device looked for chapters in every module without any", () => {
    expect(stillProposing([E210], new Map()), "E210 would stay without a plan").toBe(true);
    expect(stillProposing([E210], found)).toBe(false);
    expect(stillProposing([E210], new Map([["E210", []]])), "nothing to propose is an answer").toBe(false);
    expect(stillProposing([], new Map())).toBe(false);
  });

  it("gives way to what an assistant set, not to chapters of its that the student's own kept out", () => {
    const changes = [{ module: "S100" }, { module: "E210", listKept: true as const }, { module: null }];
    expect([...standsSetBy(changes)]).toEqual(["S100"]);
  });
});

describe("when the plan begins", () => {
  const now = { semester: "SS 2027" as const, monday: "2027-04-19", ms: 900 };
  it("keeps this semester's answer, never another one's", () => {
    const held = { semester: "SS 2027" as const, from: "2027-04-12", at: 500, known: ["a"] };
    expect(planStart("week", held, now)).toEqual(held);
    expect(planStart("week", { semester: "WS 2026/27", from: "2026-12-28", at: 100 }, now)).toEqual({
      semester: "SS 2027",
      from: "2027-04-19",
      at: 900,
    });
    expect(planStart("start", held, now)).toEqual({ semester: "SS 2027", from: null });
  });
});

describe("the bars", () => {
  it("has one for every module, a module without chapters from the device's best proposal", () => {
    expect(modules.map((m) => [m.moduleCode, m.chapters.length, m.proposal?.source])).toEqual([
      ["S100", 3, undefined],
      ["E210", 3, "nach Vorlesungswochen"],
    ]);
    expect(
      setupModules(plan, new Map(), calendar, TODAY).map((m) => m.moduleCode),
      "nothing to propose yet",
    ).toEqual(["S100"]);
  });

  it("starts at what is stored, and says what it covers in the chapter's words", () => {
    expect([standOf(s100, none), standLine(s100, none)]).toEqual([1, "Bis 1 Kapitel S100"]);
    expect(standLine(e210, none)).toBe("Noch keine Woche verstanden");
    const moved: Stands = new Map([
      ["S100", 3],
      ["E210", 2],
    ]);
    expect(sharesOf(s100, moved)).toEqual([1, 1, 1]);
    expect(standLine(s100, moved)).toBe("Alle Kapitel verstanden");
    expect(standLine(e210, moved)).toBe("Bis zur Vorlesung ab 09.11.");
    expect([proposalLine(s100), proposalLine(e210)]).toEqual([null, "3 Vorlesungswochen statt Kapiteln"]);
  });

  it("keeps an assistant's ticks with a gap as they are until the student moves the bar", () => {
    const gap = { ...s100, chapters: s100.chapters.map((c, i) => ({ ...c, share: i === 1 ? 0 : 1 })) };
    expect(sharesOf(gap, none)).toEqual([1, 0, 1]);
    expect(standLine(gap, none)).toBe("2 von 3 Kapiteln verstanden");
    expect(answerOf([gap], none)).toEqual([{ moduleCode: "S100", understood: null }]);
  });

  it("goes to the lecture in one tap in every module, by estimate where its chapters have no dates", () => {
    expect(e210.lecture, "the weeks before this one").toEqual({ count: 2, estimated: false });
    expect(s100.lecture).toEqual({ count: 1, estimated: true });
    expect([...atLecture(modules)]).toEqual([
      ["S100", 1],
      ["E210", 2],
    ]);
  });

  it("answers with every module, a proposal with its chapters", () => {
    const answer = answerOf(modules, new Map([["E210", 1]]));
    expect(answer[0]).toEqual({ moduleCode: "S100", understood: null });
    expect(answer[1]).toMatchObject({ moduleCode: "E210", understood: 1, list: { source: "nach Vorlesungswochen" } });
    expect(answer[1]?.list?.text.split("\n")).toHaveLength(3);
  });
});

it("takes from an assistant's turn only modules with chapters, never a proposal the student didn't see", () => {
  expect(
    modules.map((m) => m.moduleCode),
    "the bars have E210's proposal",
  ).toContain("E210");
  expect(answerAsStored(plan)).toEqual([{ moduleCode: "S100", understood: null }]);
});

describe("what the bars cost", () => {
  const study = {
    calendar,
    catalog: { grades: { steps: [], passed: 4 } },
    profile: { targetGrade: null },
  } as unknown as StudyData;
  const pace = (stands: Stands, minutes = [120, 120, 120, 120, 120, 60, 0]) =>
    setupPace([e210], stands, study, { ...EMPTY_PLAN.settings, minutes }, TODAY);

  it("passes no verdict before the student said anything", () => {
    expect(pace(none).headline).toBe("Noch nichts eingetragen");
    expect(pace(none).text).not.toMatch(/Std\./);
  });

  it("says the hours a week and whether they fit, and all understood", () => {
    expect(pace(new Map([["E210", 1]]))).toMatchObject({
      headline: expect.stringMatching(/^Etwa .* je Woche$/),
      text: expect.stringContaining("Das passt in deine Lernzeit."),
    });
    expect(pace(new Map([["E210", 1]]), [0, 0, 0, 0, 0, 0, 0]).text).toContain("Ohne Lernzeit");
    expect(pace(new Map([["E210", 3]])).headline).toBe("Alles verstanden");
  });

  it("fits nothing into no study time, however little is left", () => {
    // One hour over eleven weeks: within the quarter hour's tolerance of any week.
    const text = pace(new Map([["E210", 2]]), [0, 0, 0, 0, 0, 0, 0]).text;
    expect(text).toBe("Ohne Lernzeit plant Heute nichts davon ein.");
  });

  it("names no day before today when the exam is this week", () => {
    const soon = { ...e210, exam: "2026-11-18" };
    const { headline, text } = setupPace([soon], new Map([["E210", 1]]), study, EMPTY_PLAN.settings, TODAY);
    expect(headline).toMatch(/bis zur Prüfung$/);
    expect(text).not.toContain("alles verstanden");
  });
});

describe("the study time", () => {
  const even = [120, 120, 120, 120, 120, 60, 0];
  it("steps half an hour a day, Saturday half of it, within a day's limits", () => {
    expect(stepWeek(even, 1, 600)).toEqual([150, 150, 150, 150, 150, 75, 0]);
    expect(stepWeek([30, 30, 30, 30, 30, 15, 0], -1, 600)).toEqual([30, 30, 30, 30, 30, 15, 0]);
    expect(stepWeek([0, 0, 0, 0, 0, 0, 0], 1, 600)).toEqual([30, 30, 30, 30, 30, 15, 0]);
  });

  it("moves days set one by one together and leaves free days free", () => {
    expect(stepWeek([60, 0, 180, 0, 60, 0, 0], 1, 600)).toEqual([90, 0, 210, 0, 90, 0, 0]);
  });

  it("never grows when it is made shorter", () => {
    for (const week of [
      [0, 0, 0, 0, 0, 0, 0],
      [15, 0, 0, 0, 0, 0, 0],
      [15, 90, 0, 0, 0, 0, 0],
      [45, 45, 45, 45, 45, 30, 0],
    ])
      stepWeek(week, -1, 720).forEach((m, i) => expect(m, week.join()).toBeLessThanOrEqual(week[i]!));
  });

  it("says the day where the days are alike, else the week", () => {
    expect(weekTimeText(even)).toEqual({ value: "2 Std. am Tag", meta: expect.stringContaining("11 Std. je Woche") });
    expect(weekTimeText([60, 0, 180, 0, 60, 0, 0])).toEqual({
      value: "5 Std. je Woche",
      meta: "Tage einzeln eingestellt",
    });
    expect(weekTimeText([0, 0, 0, 0, 0, 0, 0]).value).toBe("keine Zeit");
  });
});
