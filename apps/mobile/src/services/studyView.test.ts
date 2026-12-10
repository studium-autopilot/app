import { describe, expect, it } from "vitest";
import { allExams, bundledCatalog, publishedCalendar, type Interests, type StudyEvent } from "@studium-autopilot/core";
import { createStudyView, type StudyInput } from "./studyView";

function event(id: string, fields: Partial<StudyEvent> = {}): StudyEvent {
  return { id, source: "central", title: id, category: "event", start: "2026-11-20", optional: false, estimated: false, resit: false, interimTest: false, cancelled: false, ...fields };
}

const central = [
  event("central:fachschaft", { groupId: "fachschaft", topic: "leisure" }),
  event("central:career", { groupId: "career-service", topic: "career" }),
  event("central:anmeldung", { groupId: "career-service", topic: "required", category: "deadline" }),
  event("central:ohne-gruppe", { topic: "scholarshipsAbroad" }),
];
const talks = [event("central:vortrag", { groupId: "studium-generale", topic: "engagement" })];
const ilias = [event("ilias:abgabe", { source: "ilias", category: "deadline" })];
const EMPTY = { series: [], sessions: [] };

function input(interests: Interests): StudyInput {
  return {
    catalog: bundledCatalog(),
    calendar: publishedCalendar(),
    profile: { studyStart: "WS 2026/27", track: "economics", leaveSemesters: [] },
    modules: [],
    central,
    offers: talks,
    interests,
    ilias,
    own: [],
    eventStates: [],
    courses: [],
    memberships: [],
    timetables: { central: EMPTY, alma: EMPTY },
    hiddenSeries: new Set(),
    iliasGroups: [],
    groupChoices: new Map(),
    today: "2026-11-16",
  };
}

describe("study view", () => {
  it("lets central dates and talks through only for followed groups and shown topics, required dates always", () => {
    const view = createStudyView();
    const ids = (interests: Interests) => view.study(input(interests)).events.map((e) => e.id);
    expect(ids({ followedGroups: new Set(["fachschaft"]), hiddenTopics: new Set() })).toEqual([
      "central:fachschaft", "central:anmeldung", "central:ohne-gruppe", "ilias:abgabe",
    ]);
    expect(ids({ followedGroups: new Set(["career-service", "studium-generale"]), hiddenTopics: new Set(["scholarshipsAbroad"]) })).toEqual([
      "central:career", "central:anmeldung", "central:vortrag", "ilias:abgabe",
    ]);
  });

  it("keeps Alma's enrollment windows of the student's courses apart from the dates, whatever the interests", () => {
    const view = createStudyView();
    const window = { from: "2026-11-02", fromMinute: 0, until: "2026-11-20", untilMinute: 1439 };
    const lecture = {
      id: "central:b110", source: "central" as const, moduleCode: "B110", kind: "lecture" as const, title: "Beispielökonomik", semester: "WS 2026/27",
      enrollment: { windows: [window], url: "https://alma.uni-tuebingen.de/x" },
    };
    const none: Interests = { followedGroups: new Set(), hiddenTopics: new Set(["courses", "career"]) };
    const study = view.study({ ...input(none), timetables: { central: { series: [lecture], sessions: [] }, alma: EMPTY } });
    expect(study.courseWindows?.map((e) => [e.title, e.registration?.until])).toEqual([["Beispielökonomik", "2026-11-20"]]);
    expect(study.events.filter((e) => e.course)).toEqual([]);
    const hidden = view.study({ ...input(none), timetables: { central: { series: [lecture], sessions: [] }, alma: EMPTY }, hiddenSeries: new Set(["central:b110"]) });
    expect(hidden.courseWindows).toEqual([]);
  });

  it("keeps a date for one weekday's parallel groups only for the student's group, the one the week keeps", () => {
    const view = createStudyView();
    const all: Interests = { followedGroups: new Set(), hiddenTopics: new Set() };
    // Invented B110 tutorials on Tuesday, Wednesday and Thursday; a sheet due a day and a half before one's tutorial, 12:00.
    const tutorial = (n: string) => ({ id: `central:b110-t${n}`, source: "central" as const, moduleCode: "B110", kind: "tutorial" as const, title: "Übung zu Beispielökonomik", group: n, semester: "WS 2026/27" });
    const session = (n: string, date: string) => ({ seriesId: `central:b110-t${n}`, date, startMinute: 600, endMinute: 720, online: false, status: "normal" as const });
    const timetables = {
      central: { series: ["1", "3", "4"].map(tutorial), sessions: [session("1", "2026-11-17"), session("3", "2026-11-18"), session("4", "2026-11-19")] },
      alma: EMPTY,
    };
    const sheet = (tag: string, weekday: number, start: string) =>
      event(`central:${start}-blatt-${tag}`, { title: `B110 BWL: Abgabe Blatt 3 (Tutorium ${tag})`, category: "deadline", start, startMinute: 720, moduleCode: "B110", topic: "required", forGroups: { kind: "tutorial", weekday } });
    const sheets = [sheet("Di", 2, "2026-11-22"), sheet("Mi", 3, "2026-11-23"), sheet("Do", 4, "2026-11-24")];
    const base = { ...input(all), central: sheets, offers: [], ilias: [], timetables };
    const unknown = view.study(base).events;
    expect(unknown.map((e) => [e.id, e.forGroups?.unsure])).toEqual(sheets.map((e) => [e.id, { week: "2026-11-24" }]));
    const choices = new Map([["WS 2026/27|B110|tutorial", "central:b110-t3"]]);
    const chosen = view.study({ ...base, groupChoices: choices });
    expect(chosen.events).toEqual([sheets[1]]);
    // Every weekday's date as the central data has them, for the tick switch to clear (`eventTick`).
    expect(chosen.groupDates).toEqual(sheets);
    const week = view.timetable(chosen, timetables.central, EMPTY, new Set(), base.today, [], choices);
    expect(week.courses.map((course) => course.mine?.seriesId)).toEqual(["central:b110-t3"]);
  });

  it("keeps the teaching language on an Alma tutorial even when parallel-group filtering drops its central groups", () => {
    const view = createStudyView();
    const all: Interests = { followedGroups: new Set(), hiddenTopics: new Set() };
    const centralGroup = (n: string) => ({
      id: `central:b110-t${n}`, source: "central" as const, moduleCode: "B110", kind: "tutorial" as const,
      title: "Tutorial on Business Administration", group: n, semester: "WS 2026/27", language: "englisch",
    });
    const centralTimetable = {
      series: ["1", "2"].map(centralGroup),
      sessions: [
        { seriesId: "central:b110-t1", date: "2026-11-17", startMinute: 615, endMinute: 705, online: false, status: "normal" as const },
        { seriesId: "central:b110-t2", date: "2026-11-18", startMinute: 855, endMinute: 945, online: false, status: "normal" as const },
      ],
    };
    const almaTimetable = {
      series: [{ id: "alma:b110-t1", source: "alma" as const, moduleCode: "B110", kind: "exercise" as const, title: "Übung zu B110", group: "1", semester: "WS 2026/27" }],
      sessions: [{ seriesId: "alma:b110-t1", date: "2026-11-17", startMinute: 615, endMinute: 705, online: false, status: "normal" as const }],
    };
    const data = view.study({ ...input(all), timetables: { central: centralTimetable, alma: almaTimetable } });
    const week = view.timetable(data, centralTimetable, almaTimetable, new Set(), "2026-11-16", [], new Map());
    expect(week.timetable.series.map((s) => [s.id, s.language])).toEqual([["alma:b110-t1", "englisch"]]);
    expect(week.timetable.sessions).toHaveLength(1);
  });

  // Verifier 06.12. (U11-V1, P051): a Master student takes B110 as a condition of admission; its course has no Alma window.
  it("hands the student's Alma series to the rules, so an outside module's exam reaches a student whose Alma timetable lists it", () => {
    const view = createStudyView();
    const all: Interests = { followedGroups: new Set(), hiddenTopics: new Set() };
    const klausur = event("central:pruefungsplan-B110-ht", { title: "Klausur B110", category: "exam", start: "2027-02-08", moduleCode: "B110", topic: "required" });
    const lecture = { id: "alma:b110", source: "alma" as const, moduleCode: "B110", kind: "lecture" as const, title: "B110 Einführung in die BWL", semester: "WS 2026/27" };
    const master = {
      ...input(all),
      catalog: bundledCatalog("msc-economics-po2023"),
      profile: { programme: "msc-economics-po2023" as const, studyStart: "WS 2026/27", track: "open", leaveSemesters: [] },
      central: [klausur],
      offers: [],
      ilias: [],
    };
    const exams = (timetables: StudyInput["timetables"]) => allExams(view.study({ ...master, timetables }), master.today).map((e) => e.event.id);
    expect(exams({ central: EMPTY, alma: { series: [lecture], sessions: [] } })).toEqual([klausur.id]);
    expect(exams({ central: EMPTY, alma: EMPTY })).toEqual([]);
  });

  it("returns the same study data while nothing it reads changed", () => {
    const view = createStudyView();
    const interests: Interests = { followedGroups: new Set(), hiddenTopics: new Set() };
    const same = input(interests);
    expect(view.study(same)).toBe(view.study({ ...same }));
  });
});
