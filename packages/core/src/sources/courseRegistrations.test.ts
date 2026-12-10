import { describe, expect, it } from "vitest";
import type { CourseSeries, RegistrationWindow } from "../events/types";
import { trackRules } from "../study/rules/track";
import { studyTimeline } from "../study/semester/studySemesters";
import { calendar, catalog, profile, state } from "../study/testFixtures";
import { courseRegistrationEvents, type CourseRegistrationInput } from "./courseRegistrations";
import { lockScreenTitle } from "./lockScreen";
import { NO_GROUP } from "./myGroups";

const TODAY = "2026-11-09";
const URL = "https://alma.uni-tuebingen.de/alma/pages/startFlow.xhtml?_flowId=detailView-flow&unitId=1&periodId=237";
const OPEN: RegistrationWindow = { from: "2026-11-02", fromMinute: 0, until: "2026-11-20", untilMinute: 1439 };
const LATE: RegistrationWindow = { from: "2026-11-23", fromMinute: 600, until: "2026-11-27", untilMinute: 720 };
const SPRING: RegistrationWindow = { from: "2027-02-01", fromMinute: 0, until: "2027-03-31", untilMinute: 1439 };

const series = (id: string, moduleCode: string, windows: RegistrationWindow[], extra: Partial<CourseSeries> = {}): CourseSeries => ({
  id: `central:${id}`,
  source: "central",
  moduleCode,
  kind: "lecture",
  title: `Beispielkurs ${moduleCode}`,
  semester: "WS 2026/27",
  ...(windows.length ? { enrollment: { windows, url: URL } } : {}),
  ...extra,
});

const who = profile();
const input = (central: CourseSeries[], extra: Partial<CourseRegistrationInput> = {}, modules = [state("B110")]): CourseRegistrationInput => ({
  central: { series: central, sessions: [] },
  alma: { series: [], sessions: [] },
  relevance: { catalog, profile: who, modules, timeline: studyTimeline(who, calendar, TODAY, trackRules(catalog, who.track).regularStudySemesters) },
  hidden: new Set(),
  choices: new Map(),
  ...extra,
});

const exercise = (group: string, windows: RegistrationWindow[]) =>
  series(`b110-ue-${group}`, "B110", windows, { kind: "exercise", title: "Übung zur Beispielökonomik", group });
const groupsOf = (events: ReturnType<typeof courseRegistrationEvents>) => events.map((e) => [e.course?.group ?? "Kurs", e.registration?.from]);

describe("courseRegistrationEvents", () => {
  it("makes one registration per course and window, for the courses the student takes this semester or the next", () => {
    const events = courseRegistrationEvents(
      input([
        series("b110", "B110", [OPEN]),
        series("b200-now", "B200", [OPEN]), // a second-semester module: not this semester's
        series("b200-next", "B200", [SPRING], { semester: "SS 2027" }), // but next semester's
        series("b350", "B350", [OPEN]), // a focus area not chosen
        series("b110-old", "B110", [OPEN], { semester: "SS 2026" }),
        series("b110-none", "B110", [], { kind: "seminar" }),
      ]),
      TODAY,
    );
    expect(events.map((e) => [e.moduleCode, e.course?.semester, e.registration?.from])).toEqual([
      ["B110", "WS 2026/27", "2026-11-02"],
      ["B200", "SS 2027", "2027-02-01"],
    ]);
  });

  it("doesn't take a module running now for its course next semester", () => {
    const next = series("b110-next", "B110", [SPRING], { semester: "SS 2027" });
    expect(courseRegistrationEvents(input([next], {}, [state("B110", { status: "running" })]), TODAY)).toEqual([]);
    expect(courseRegistrationEvents(input([series("b110", "B110", [OPEN])], {}, [state("B110", { status: "running" })]), TODAY)).toHaveLength(1);
  });

  it("gives a window every group carries to the course, and one only some groups carry to each of them", () => {
    expect(groupsOf(courseRegistrationEvents(input([exercise("1", [OPEN]), exercise("2", [OPEN, LATE]), exercise("3", [OPEN])]), TODAY))).toEqual([
      ["Kurs", "2026-11-02"],
      ["2", "2026-11-23"],
    ]);
    // Groups without any window count: group 3's own window is not the course's.
    expect(groupsOf(courseRegistrationEvents(input([exercise("1", []), exercise("2", []), exercise("3", [LATE])]), TODAY))).toEqual([["3", "2026-11-23"]]);
    // Once the student chose a group, the other groups' own windows go.
    const chosen = new Map([["WS 2026/27|B110|exercise", "central:b110-ue-2"]]);
    const both = [exercise("1", [OPEN]), exercise("2", [LATE]), exercise("3", [])];
    expect(groupsOf(courseRegistrationEvents(input(both, { choices: chosen }), TODAY))).toEqual([["2", "2026-11-23"]]);
    expect(courseRegistrationEvents(input(both, { choices: new Map([["WS 2026/27|B110|exercise", NO_GROUP]]) }), TODAY)).toEqual([]);
  });

  it("keeps two courses of one module apart, follows the Alma timetable and leaves out what the student hid", () => {
    const two = [series("a", "B110", [OPEN], { title: "Markenführung" }), series("b", "B110", [OPEN], { title: "Internationales Marketing" })];
    expect(courseRegistrationEvents(input(two), TODAY).map((e) => e.title)).toEqual(["Markenführung", "Internationales Marketing"]);
    const elective = series("b350", "B350", [OPEN]);
    const alma = { series: [{ ...elective, id: "alma:b350", source: "alma" as const }], sessions: [] };
    expect(courseRegistrationEvents(input([elective], { alma }), TODAY)).toHaveLength(1);
    expect(courseRegistrationEvents(input([elective], { alma, hidden: new Set(["alma:b350"]) }), TODAY)).toEqual([]);
    const groups = [exercise("1", [OPEN]), exercise("2", [OPEN])];
    expect(courseRegistrationEvents(input(groups, { hidden: new Set(["central:b110-ue-1"]) }), TODAY)).toHaveLength(1);
    expect(courseRegistrationEvents(input(groups, { hidden: new Set(["central:b110-ue-1", "central:b110-ue-2"]) }), TODAY)).toEqual([]);
  });

  it("is a course registration at Alma with the course's page, its id kept when Alma moves the end, never a title on the lock screen", () => {
    const [event] = courseRegistrationEvents(input([series("b110", "B110", [LATE])]), TODAY);
    expect(event).toMatchObject({
      source: "central",
      category: "deadline",
      start: "2026-11-23",
      startMinute: 600,
      end: "2026-11-27",
      endMinute: 720,
      place: "Alma",
      registration: { kind: "course", from: "2026-11-23", fromMinute: 600, until: "2026-11-27", untilMinute: 720 },
      sourceUrl: URL,
    });
    expect(event && lockScreenTitle(event)).toBeNull();
    const [moved] = courseRegistrationEvents(input([series("b110", "B110", [{ ...LATE, until: "2027-01-15" }])]), TODAY);
    expect(moved?.id).toBe(event?.id);
    // Two windows opening together keep an id each.
    const twice = courseRegistrationEvents(input([series("b110", "B110", [LATE, { ...LATE, until: "2027-01-15" }])]), TODAY);
    expect(new Set(twice.map((e) => e.id)).size).toBe(2);
    // It names its course, for one tick on all the course's windows; a group's own window names the course too.
    expect(event?.enrollsIn).toEqual({ semester: "WS 2026/27", title: "Beispielkurs B110" });
    const own = courseRegistrationEvents(input([exercise("1", [OPEN]), exercise("2", [OPEN, LATE])]), TODAY);
    expect(own.map((e) => [e.course?.group ?? "Kurs", e.enrollsIn?.title])).toEqual([
      ["Kurs", "Übung zur Beispielökonomik"],
      ["2", "Übung zur Beispielökonomik"],
    ]);
    // From midnight a window opens with its day: no opening time to show or ring.
    const [midnight] = courseRegistrationEvents(input([series("b110", "B110", [OPEN])]), TODAY);
    expect(midnight).not.toHaveProperty("startMinute");
    expect(midnight?.registration).toEqual({ kind: "course", from: "2026-11-02", until: "2026-11-20", untilMinute: 1439 });
  });
});
