import { describe, expect, it } from "vitest";
import ieJson from "../../../data/catalogs/bsc-ie-po2023.json";
import ecoJson from "../../../data/catalogs/msc-economics-po2023.json";
import vwlJson from "../../../data/catalogs/nf-vwl-po2023.json";
import type { ProgrammeCatalog } from "../rules/types";
import { catalog, profile, state, studyData } from "../testFixtures";
import { studyProgress } from "./progress";

const FIRST_SEMESTER = ["B110", "S100", "S110", "E101", "B180"];

describe("study progress", () => {
  it("places the modules of the track's model plan and sums planned and earned ECTS per semester", () => {
    const data = studyData({ modules: [state("B110", { status: "passed", grade: 1.7 }), state("B180", { status: "passed", additional: true })] });
    const progress = studyProgress(data, "2026-11-09");
    const first = progress.semesters[0];
    expect(first?.modules.map((m) => m.code).sort()).toEqual([...FIRST_SEMESTER].sort());
    expect(first).toMatchObject({ when: "current", plannedEcts: 24, earnedEcts: 6 });
    expect(progress.semesters[1]?.when).toBe("future");
    expect(progress.semesters[2]?.choosable).toEqual(["B220", "B250", "B290", "J200"]);
  });

  it("sets the milestones of the regulations", () => {
    const progress = studyProgress(studyData({ profile: profile({ track: "open" }) }), "2026-11-09");
    expect(progress.milestones.map((m) => `${m.kind} ${m.date} ${String(m.done)}`)).toEqual([
      "chooseTrack 2027-10-01 false",
      "abroadApplication 2027-11-01 null",
      "thesisAllocation 2028-06-01 null",
      "orientation 2028-09-30 false",
      "studyAbroad 2028-12-30 null",
      "thesis 2029-04-16 false",
      "degree 2029-09-30 false",
      "allExams 2031-03-31 false",
    ]);
  });

  it("dates the programme's rules with their sources: months as a span, a day as a deadline, none where the semester lacks the month", () => {
    const at = (data: ReturnType<typeof studyData>, kind: string) => studyProgress(data, "2026-11-09").milestones.find((m) => m.kind === kind);
    const winter = studyData({ profile: profile({ track: "open" }) });
    expect(at(winter, "thesisAllocation")).toMatchObject({ studySemester: 4, months: [6, 7], rule: { sources: [{ kind: "website" }, { kind: "office" }] } });
    expect(at(winter, "chooseTrack")?.rule?.sources[0]).toMatchObject({ doc: "Musterplan", kind: "modelPlan" });
    expect(at(winter, "allExams")?.rule?.sources[0]).toMatchObject({ doc: "BT EcoBA 2023", ref: "§ 12 S. 1", kind: "ordinance" });
    // A summer start: the 3rd study semester is a summer one and holds no November, the 4th no June.
    const summer = studyData({ profile: profile({ track: "open", studyStart: "SS 2026" }) });
    expect(at(summer, "abroadApplication")).toBeUndefined();
    expect(at(summer, "thesisAllocation")).toBeUndefined();
    const ie = studyData({ catalog: ieJson as unknown as ProgrammeCatalog, profile: profile({ track: "open" }) });
    expect(at(ie, "chooseTrack")).toMatchObject({ date: "2027-01-31", studySemester: 1, done: false });
    expect(at(ie, "chooseTrack")?.months).toBeUndefined();
  });

  it("says where a done step was reached: the Orientierungsprüfung in the semester of its last module, never after today", () => {
    const at = (data: ReturnType<typeof studyData>, today: string, kind: string) => studyProgress(data, today).milestones.find((m) => m.kind === kind);
    const passed = (code: string, plannedSemester: string) => state(code, { status: "passed", plannedSemester });
    const year = studyData({ modules: [passed("B110", "WS 2026/27"), passed("S110", "WS 2026/27"), passed("E101", "WS 2026/27"), passed("B200", "SS 2027")] });
    // Passed by the end of SS 2027; its deadline is the end of the 4th study semester, a year later.
    expect(at(year, "2027-11-12", "orientation")).toMatchObject({ done: true, date: "2028-09-30", reached: "2027-09-30", past: false });
    // Passed this semester: reached today, not at the semester's end.
    expect(at(year, "2027-08-01", "orientation")?.reached).toBe("2027-08-01");
    // The track, chosen in the profile: by its date where that is behind, else today.
    expect(at(year, "2026-11-12", "chooseTrack")).toMatchObject({ done: true, date: "2027-10-01", reached: "2026-11-12" });
    expect(at(year, "2027-11-12", "chooseTrack")?.reached).toBe("2027-10-01");
    expect(at(studyData({ profile: profile({ track: "open" }) }), "2026-11-12", "chooseTrack")?.reached).toBeUndefined();
  });

  it("keeps a span of months ahead until its last month ends", () => {
    const at = (today: string) => studyProgress(studyData({ profile: profile({ track: "open" }) }), today).milestones.find((m) => m.kind === "thesisAllocation");
    expect(at("2028-07-20")).toMatchObject({ date: "2028-06-01", months: [6, 7], past: false });
    expect(at("2028-08-01")?.past).toBe(true);
  });

  it("asks for the track only where there is one to choose, and not chosen means a track of this catalog", () => {
    const kinds = (data: ReturnType<typeof studyData>) => studyProgress(data, "2026-11-09").milestones.map((m) => `${m.kind} ${String(m.done)}`);
    expect(kinds(studyData())).toContain("chooseTrack true");
    expect(kinds(studyData({ profile: profile({ track: "physics" }) }))).toContain("chooseTrack false");
    const single = studyData();
    const oneTrack = { ...single, catalog: { ...single.catalog, tracks: single.catalog.tracks.slice(0, 1) } };
    expect(kinds(oneTrack).some((kind) => kind.startsWith("chooseTrack"))).toBe(false);
  });

  it("takes the milestones from the catalog: only what a programme has, the thesis in its planned semester", () => {
    const kinds = (data: ReturnType<typeof studyData>) => studyProgress(data, "2026-11-09").milestones.map((m) => `${m.kind} ${m.studySemester}`);
    const nebenfach = studyData({ catalog: vwlJson as unknown as ProgrammeCatalog, profile: profile({ track: "open" }) });
    expect(kinds(nebenfach)).toEqual(["orientation 4", "degree 6", "allExams 9"]);
    const master = studyData({ catalog: ecoJson as unknown as ProgrammeCatalog, profile: profile({ track: "standard" }) });
    expect(kinds(master)).toEqual(["abroadApplication 1", "thesis 4", "degree 4", "allExams 7"]);
    const early = studyData({ modules: [state("BA302", { status: "planned", plannedSemester: "WS 2028/29" })] });
    expect(kinds(early)).toContain("thesis 5");
  });

  it("counts the days of the regular study time and forecasts from the pace so far", () => {
    const progress = studyProgress(studyData(), "2026-10-18");
    expect(progress.journey).toMatchObject({ day: 18, totalDays: 1096, daysLeft: 1078, forecast: { kind: "regular", lastSemester: "SS 2029" } });
    const behind = studyData({ modules: [...FIRST_SEMESTER, "S111", "B200", "E130", "E170"].map((code) => state(code, { status: "passed" })) });
    const late = studyProgress(behind, "2027-10-18").journey;
    expect(late.forecast).toEqual({
      kind: "behind", ectsPerSemester: 27, semestersNeeded: 7, cause: "pace", lastSemester: "WS 2029/30", end: "2030-03-31", estimated: true,
    });
    expect(late.stations.map((s) => `${s.entry.semester.name}${s.extra ? " extra" : ""}`)).toEqual([
      "WS 2026/27", "SS 2027", "WS 2027/28", "SS 2028", "WS 2028/29", "SS 2029", "WS 2029/30 extra",
    ]);
    const onTrack = studyData({ modules: [...FIRST_SEMESTER, "S111", "B200", "E130", "E170", "B130"].map((code) => state(code, { status: "passed" })) });
    expect(studyProgress(onTrack, "2027-10-18").journey).toMatchObject({ forecast: { kind: "onTrack", lastSemester: "SS 2029", end: "2029-09-30" } });
    expect(studyProgress(onTrack, "2027-10-18").journey.stations).toHaveLength(6);
  });

  it("runs the journey on to a module the student planned past the study time, and puts the thesis there", () => {
    const data = studyData({
      modules: [state("E130", { status: "planned", plannedSemester: "WS 2029/30" }), state("BA302", { status: "planned", plannedSemester: "SS 2030" })],
    });
    const progress = studyProgress(data, "2026-11-09");
    expect(progress.journey.forecast).toMatchObject({ kind: "behind", cause: "plan", semestersNeeded: 8, ectsPerSemester: null, lastSemester: "SS 2030" });
    expect(progress.journey.stations.filter((s) => s.extra).map((s) => s.entry.studySemester)).toEqual([7, 8]);
    expect(progress.milestones.find((m) => m.kind === "thesis")).toMatchObject({ studySemester: 8, date: "2030-04-15" });
    expect(progress.milestones.find((m) => m.kind === "degree")?.date).toBe("2029-09-30");
  });

  it("needs a semester after today's for a failed module, unless its retake is planned later", () => {
    const thesis = (overrides: Parameters<typeof state>[1]) => studyData({ modules: [state("BA302", { status: "failed", plannedSemester: "SS 2029", ...overrides })] });
    expect(studyProgress(thesis({}), "2029-07-20").journey.forecast).toMatchObject({ kind: "behind", cause: "retake", semestersNeeded: 7 });
    expect(studyProgress(thesis({ plannedSemester: "SS 2030" }), "2029-07-20").journey.forecast).toMatchObject({ cause: "retake", semestersNeeded: 8 });
    const early = studyData({ modules: [state("E101", { status: "failed" })] });
    expect(studyProgress(early, "2027-05-01").journey.forecast.kind).toBe("regular");
  });

  it("shows at most four semesters past the study time, and the leave semesters on the way", () => {
    const slow = studyProgress(studyData({ modules: [state("B110", { status: "passed" })] }), "2027-10-18").journey;
    expect(slow.forecast).toMatchObject({ kind: "behind", cause: "pace", ectsPerSemester: 3, semestersNeeded: 60 });
    expect(slow.stations).toHaveLength(10);
    const leave = studyData({
      profile: profile({ leaveSemesters: ["SS 2027", "SS 2030"] }),
      modules: [state("E130", { status: "planned", plannedSemester: "WS 2030/31" })],
    });
    const stations = studyProgress(leave, "2026-11-09").journey.stations;
    expect(stations.map((s) => `${s.entry.studySemester ?? "leave"}${s.extra ? " extra" : ""}`)).toEqual([
      "1", "leave", "2", "3", "4", "5", "6", "leave extra", "7 extra",
    ]);
  });

  it("past the study time without all ECTS, today's semester is the least it takes", () => {
    const data = studyData({ profile: profile({ studyStart: "WS 2025/26" }) });
    expect(studyProgress(data, "2029-01-10").journey.forecast).toMatchObject({ kind: "behind", cause: "overtime", semestersNeeded: 7, ectsPerSemester: null });
  });

  it("with all ECTS in, the pace no longer asks for more semesters", () => {
    const all = catalog.modules.map((module) => state(module.code, { status: "passed" }));
    const data = studyData({ profile: profile({ studyStart: "WS 2022/23" }), modules: all });
    const forecast = studyProgress(data, "2029-01-10").journey.forecast;
    expect(forecast.kind).toBe("onTrack");
  });

  it("counts the days of the regular study time also once the timeline runs past it", () => {
    const progress = studyProgress(studyData({ profile: profile({ studyStart: "WS 2025/26" }) }), "2029-01-10");
    expect(progress.timeline.semesters).toHaveLength(7);
    expect(progress).toMatchObject({ afterEnd: true, journey: { day: 1096, totalDays: 1096, daysLeft: 0 } });
  });
});
