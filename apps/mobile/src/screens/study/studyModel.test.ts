import { describe, expect, it } from "vitest";
import {
  bundledCatalog, catalogModule, publishedCalendar, studyProgress, type CourseSeries, type EventData, type ModuleState, type Session,
  type StudyData, type StudyEvent, type TrackChoice,
} from "@studium-autopilot/core";
import { almaPage, byBlock, examFact, gradeParts, hasExam, moduleAgenda, moduleItems, orientationSlots, rowPills, searchModules, semesterGroups } from "./studyModel";

const catalog = bundledCatalog();
const data = (events: StudyEvent[]): EventData => ({
  catalog,
  profile: { studyStart: "WS 2026/27", track: "economics", leaveSemesters: [] },
  modules: [],
  events,
  eventStates: [],
});
const event = (id: string, start: string, fields: Partial<StudyEvent> = {}): StudyEvent => ({
  id, source: "central", title: id, category: "event", start, moduleCode: "E101", optional: false, estimated: false, resit: false, interimTest: false, cancelled: false, ...fields,
});
const series = (id: string, fields: Partial<CourseSeries> = {}): CourseSeries => ({ id, source: "alma", moduleCode: "E101", kind: "lecture", title: id, semester: "WS 2026/27", ...fields });
const session = (seriesId: string, date: string, startMinute: number, fields: Partial<Session> = {}): Session => ({
  seriesId, date, startMinute, endMinute: startMinute + 90, online: false, status: "normal", ...fields,
});

describe("module page", () => {
  it("lists the next three sessions and dates in time order, without exams, cancelled or finished sessions", () => {
    const timetable = {
      series: [series("vl"), series("ue", { kind: "exercise" }), series("other", { moduleCode: "B110" })],
      sessions: [
        session("vl", "2026-11-09", 600), // ended at 11:30
        session("vl", "2026-11-10", 600, { status: "cancelled" }),
        session("ue", "2026-11-12", 840),
        session("other", "2026-11-11", 600),
        session("vl", "2026-11-17", 600),
      ],
    };
    const events = [event("abgabe", "2026-11-11", { category: "deadline", startMinute: 1439 }), event("klausur", "2026-11-10", { category: "exam" })];
    const agenda = moduleAgenda(data(events), timetable, "E101", "2026-11-09", 720);
    expect(agenda.map((item) => (item.kind === "event" ? item.event.id : `${item.series.id} ${item.session.date}`))).toEqual([
      "abgabe", "ue 2026-11-12", "vl 2026-11-17",
    ]);
  });

  it("lists a class once and drops it once it has ended, from Alma or ILIAS alike; a deadline stays through its day (review b3, B290)", () => {
    // Alma's seminar 14:00–16:00 and ILIAS's session object for it, 14:15–15:45 (the ILIAS calendar named it module teaching).
    const timetable = { series: [series("seminar", { kind: "seminar" })], sessions: [session("seminar", "2026-11-16", 840, { endMinute: 960 }), session("seminar", "2026-11-23", 840, { endMinute: 960 })] };
    const ilias = (id: string, start: string) => event(id, start, { source: "ilias", category: "teaching", startMinute: 855, endMinute: 945 });
    const events = [
      ilias("session-6", "2026-11-16"),
      ilias("session-7", "2026-11-23"),
      // A lecture change no timetable session stands for, and a deadline that passed at noon.
      event("zweite-vorlesung", "2026-11-16", { category: "teaching", startMinute: 600, endMinute: 690 }),
      event("abgabe", "2026-11-16", { category: "deadline", startMinute: 720 }),
    ];
    const ids = (minute: number) =>
      moduleAgenda(data(events), timetable, "E101", "2026-11-16", minute).map((item) => (item.kind === "event" ? item.event.id : `${item.series.id} ${item.session.date}`));
    expect(ids(9 * 60)).toEqual(["zweite-vorlesung", "abgabe", "seminar 2026-11-16"]);
    expect(ids(15 * 60)).toEqual(["abgabe", "seminar 2026-11-16", "seminar 2026-11-23"]);
    expect(ids(16 * 60 + 5)).toEqual(["abgabe", "seminar 2026-11-23"]);
  });

  // Orchestrator, 16.11.: listed once, the seminar lost ILIAS's "Session 6: Global Value Chains"; Heute's sheet names it.
  it("gives a session the title of the ILIAS session at its slot, which it stands for", () => {
    const timetable = { series: [series("seminar", { kind: "seminar" })], sessions: [session("seminar", "2026-11-16", 840, { endMinute: 960 }), session("seminar", "2026-11-23", 840, { endMinute: 960 })] };
    const events = [
      event("session-6", "2026-11-16", { source: "ilias", category: "teaching", title: "Session 6: Global Value Chains", startMinute: 855, endMinute: 945 }),
      // Another module's ILIAS session at the same slot names nothing here.
      event("other", "2026-11-23", { source: "ilias", category: "teaching", title: "Vorlesung 9", moduleCode: "B110", startMinute: 855, endMinute: 945 }),
    ];
    const titles = moduleAgenda(data(events), timetable, "E101", "2026-11-16", 9 * 60).map((item) => (item.kind === "session" ? (item.ilias ?? null) : item.event.id));
    expect(titles).toEqual(["Session 6: Global Value Chains", null]);
  });

  it("leaves a passed module's teaching out, but keeps its other dates (review o3: B110 \"bestanden\" with a lecture change)", () => {
    const timetable = { series: [series("vl")], sessions: [session("vl", "2026-11-17", 600)] };
    const events = [event("zweite-vorlesung", "2026-11-16", { category: "teaching" }), event("einsicht", "2026-11-20", { category: "deadline" })];
    const ids = (status: ModuleState["status"]) =>
      moduleAgenda({ ...data(events), modules: [{ code: "E101", status }] }, timetable, "E101", "2026-11-12", 720).map((item) =>
        item.kind === "event" ? item.event.id : item.series.id,
      );
    expect(ids("passed")).toEqual(["einsicht"]);
    expect(ids("recognised")).toEqual(["einsicht"]);
    expect(ids("failed")).toEqual(["zweite-vorlesung", "vl", "einsicht"]);
  });

  it("says a passed module's exam was taken, never \"Termin folgt\" (review o3: B110 \"bestanden\" beside it)", () => {
    const exam = { date: "2026-02-09" };
    expect(examFact(null, "passed", true)).toBeNull();
    expect(examFact(null, "recognised", true)).toBeNull();
    expect(examFact(exam, "passed", true)).toBe("taken");
    expect(examFact(exam, "recognised", true)).toBeNull();
    expect(examFact(exam, "registered", true)).toBe("next");
    expect(examFact(null, "registered", true)).toBe("pending");
    expect(examFact(null, "open", false)).toBeNull();
  });

  it("has an exam row only for modules with an exam", () => {
    const has = (code: string) => hasExam(catalog, catalogModule(catalog, code) ?? catalog.modules[0]!);
    expect([has("E101"), has("E313"), has("SQ100"), has("BA302"), has("SQ888")]).toEqual([true, true, false, false, false]);
  });

  it("opens the newest semester's lecture in Alma", () => {
    const timetable = {
      series: [
        series("old", { semester: "SS 2026", sourceUrl: "https://alma.uni-tuebingen.de/old" }),
        series("ue", { kind: "exercise", sourceUrl: "https://alma.uni-tuebingen.de/ue" }),
        series("vl", { sourceUrl: "https://alma.uni-tuebingen.de/vl" }),
        series("own", { source: "own" }),
      ],
      sessions: [],
    };
    expect(almaPage(timetable, "E101")).toBe("https://alma.uni-tuebingen.de/vl");
    expect(almaPage(timetable, "B110")).toBeNull();
  });
});

const study = (modules: ModuleState[] = [], track: TrackChoice = "economics"): StudyData => ({
  catalog,
  calendar: publishedCalendar(),
  profile: { studyStart: "WS 2026/27", track, leaveSemesters: [] },
  modules,
  events: [],
  eventStates: [],
  courses: [],
});

describe("Studium list", () => {
  it("finds any catalog module by code or by words of its title, also outside the plan", () => {
    const data = study();
    const timeline = studyProgress(data, "2026-11-09").timeline;
    expect(searchModules(data, timeline, "e313").map((i) => i.module.code)).toEqual(["E313"]);
    const found = searchModules(data, timeline, "einführung bwl").map((i) => i.module.code);
    expect(found).toContain("B110");
    expect(searchModules(data, timeline, "  ")).toEqual([]);
  });

  it("shows the Studienverlauf: modules and milestones per semester, choosable modules, the unplaced last", () => {
    const data = study([{ code: "E313", status: "planned" }], "open");
    const progress = studyProgress(data, "2026-11-09");
    const groups = semesterGroups(data, progress, moduleItems(data, progress.timeline));
    const codes = (key: string, part: "items" | "choosable") => groups.find((g) => g.key === key)?.[part].map((i) => i.module.code) ?? [];
    expect(codes("WS 2026/27", "items").sort()).toEqual(["B110", "B180", "E101", "S100", "S110"]);
    // With the track open, a module compulsory in only some tracks is an option in its recommended semester.
    expect(codes("WS 2027/28", "choosable")).toContain("E230");
    expect(groups.find((g) => g.key === "WS 2027/28")?.milestones.map((m) => m.kind)).toEqual(["chooseTrack", "abroadApplication"]);
    expect(groups.at(-1)).toMatchObject({ key: "none", semester: null });
    expect(codes("none", "items")).toEqual(["E313"]);
  });

  it("groups by the blocks of the track with their names, a module under the block it counts in or would once planned", () => {
    const groups = (data: StudyData) =>
      byBlock(data, moduleItems(data, studyProgress(data, "2026-11-09").timeline)).map((g) => [g.label, g.items.map((i) => i.module.code).join(" ")]);
    const economics = study([
      { code: "E313", status: "planned" },
      { code: "B220", status: "passed", additional: true },
      { code: "SQ888", status: "planned" },
    ]);
    expect(groups(economics)).toEqual([
      ["Pflichtbereich", "B110 B130 B180 B200 B240 E101 E130 E170 E210 E230 S100 S110 S111 S220"],
      ["Schlüsselqualifikationen", "SQ100"],
      ["Schwerpunktbereiche", "B220 E313"],
      ["Bachelorarbeit", "BA302"],
      ["Weitere", "SQ888"],
    ]);
    const open = study([{ code: "B240", status: "planned", countsIn: "profileBusiness" }], "open");
    expect(groups(open).map(([label]) => label)).toEqual(["Pflichtbereich", "Profilbildungsbereich BWL", "Schlüsselqualifikationen", "Bachelorarbeit"]);
  });

  it("marks a Zusatzleistung, which 'Nach Teil' lists under the block it would count in", () => {
    const data = study([{ code: "B220", status: "passed", additional: true }, { code: "E313", status: "planned" }]);
    const items = moduleItems(data, studyProgress(data, "2026-11-09").timeline);
    const pills = (code: string) => rowPills(items.find((i) => i.module.code === code)!).map((p) => p.label);
    expect(pills("B220")).toEqual(["bestanden", "Zusatzleistung"]);
    expect(pills("E313")).toEqual(["geplant"]);
    expect(pills("B110")).toEqual([]);
  });

  it("names the parts of the Gesamtnote by their blocks, the smaller share first", () => {
    const parts = (data: StudyData) => gradeParts(data);
    const economics = study([{ code: "B110", status: "passed", grade: 2.3 }]);
    expect(parts(economics)).toEqual([
      { name: "Pflichtbereich", weight: 0.34, mean: 2.3, graded: 6, total: 84 },
      { name: "Schwerpunktbereiche und Bachelorarbeit", weight: 0.66, mean: null, graded: 0, total: 87 },
    ]);
    expect(parts(study([], "none"))[0]?.name).toBe("Pflichtbereich, Profilbildungsbereich VWL und Profilbildungsbereich BWL");
  });

  it("counts the Orientierungsprüfung in slots of its smallest module, filled by the passed ones", () => {
    expect(orientationSlots(study([]), ["B110", "S100"])).toEqual(["B110", "S100", null, null]);
    expect(orientationSlots(study([]), ["B110", "S100", "S110", "E101", "S111"])).toEqual(["B110", "S100", "S110", "E101"]);
    const vwl = { ...study([]), catalog: bundledCatalog("nf-vwl-po2023"), profile: { studyStart: "WS 2026/27", track: "standard", leaveSemesters: [] } };
    expect(orientationSlots(vwl, [])).toEqual([null, null, null]);
    const master = { ...study([]), catalog: bundledCatalog("msc-economics-po2023"), profile: { studyStart: "WS 2026/27", track: "standard", leaveSemesters: [] } };
    expect(orientationSlots(master, [])).toBeNull();
  });
});
