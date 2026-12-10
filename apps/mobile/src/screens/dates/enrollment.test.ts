import { describe, expect, it } from "vitest";
import { bundledCatalog, publishedCalendar, type StudyData, type StudyEvent } from "@studium-autopilot/core";
import { enrollmentEvents, enrollmentLine, registeredWindows } from "./enrollment";

const TODAY = "2026-11-16";
const NONE = new Set<string>();

function window(id: string, from: string, until: string, extra: Partial<StudyEvent> = {}, fromMinute?: number, untilMinute = 1439): StudyEvent {
  return {
    id: `central:enrollment/${id}`,
    source: "central",
    title: "Übung zur Beispielökonomik",
    category: "deadline",
    start: from,
    end: until,
    place: "Alma",
    moduleCode: "B110",
    optional: false,
    estimated: false,
    resit: false,
    interimTest: false,
    cancelled: false,
    registration: { kind: "course", from, ...(fromMinute !== undefined ? { fromMinute } : {}), until, untilMinute },
    course: { semester: "WS 2026/27", kind: "exercise" },
    ...extra,
  };
}

const COURSE = { semester: "WS 2026/27", moduleCode: "B110", kind: "exercise" as const };

describe("enrollmentEvents", () => {
  it("gives a group its own windows, else the course's", () => {
    const course = window("a", "2026-11-02", "2026-11-20");
    const own = window("b", "2026-11-23", "2026-11-27", { course: { semester: "WS 2026/27", kind: "exercise", group: "2" } });
    const lecture = window("c", "2026-11-02", "2026-11-20", { course: { semester: "WS 2026/27", kind: "lecture" } });
    const windows = [course, own, lecture];
    expect(enrollmentEvents(windows, COURSE)).toEqual([course]);
    expect(enrollmentEvents(windows, { ...COURSE, group: "2" })).toEqual([own]);
    expect(enrollmentEvents(windows, { ...COURSE, group: "3" })).toEqual([course]);
  });

  it("keeps two courses of one module apart by title; only an Alma series spelled otherwise gets the module's", () => {
    const brand = window("d", "2026-11-02", "2026-11-20", { title: "Markenführung" });
    const marketing = window("e", "2026-11-02", "2026-11-20", { title: "Internationales Marketing" });
    expect(enrollmentEvents([brand, marketing], { ...COURSE, title: "Markenführung", source: "central" })).toEqual([brand]);
    expect(enrollmentEvents([marketing], { ...COURSE, title: "Markenführung", source: "central" })).toEqual([]);
    expect(enrollmentEvents([brand, marketing], { ...COURSE, title: "Marken-Führung (Alma)", source: "alma" })).toEqual([brand, marketing]);
  });
});

describe("enrollmentLine", () => {
  it("says until when an open window closes, from when a coming one opens, and nothing once all are over", () => {
    const open = window("a", "2026-11-02", "2026-11-20", {}, undefined, 720);
    expect(enrollmentLine([open], [], NONE, TODAY)).toMatchObject({ text: "Anmeldung bis Fr 20.11., 12:00", distance: "in 4 Tagen", place: "Alma", soon: true, registered: false });
    const coming = window("b", "2027-02-01", "2027-03-31");
    expect(enrollmentLine([coming], [], NONE, TODAY)).toMatchObject({ text: "Anmeldung ab Mo 01.02.", distance: "in 77 Tagen", soon: false });
    expect(enrollmentLine([window("c", "2027-02-01", "2027-03-31", {}, 540)], [], NONE, TODAY)?.text).toBe("Anmeldung ab Mo 01.02., 09:00");
    expect(enrollmentLine([open, coming], [], NONE, TODAY)?.event).toBe(open);
    expect(enrollmentLine([window("d", "2026-08-01", "2026-10-18")], [], NONE, TODAY)).toBeNull();
  });

  it("leaves out a hidden window and says \"angemeldet\" as Anmeldungen does, never amber then", () => {
    const open = window("a", "2026-11-02", "2026-11-18");
    expect(enrollmentLine([open], [{ eventId: open.id, done: false, hidden: true, updatedAt: 0 }], NONE, TODAY)).toBeNull();
    expect(enrollmentLine([open], [], new Set([open.id]), TODAY)).toMatchObject({ registered: true, soon: false });
  });
});

describe("registeredWindows", () => {
  it("counts a window ticked off, and one that is one row with an ILIAS group the student is in", () => {
    const ticked = window("a", "2026-11-02", "2026-11-20");
    const alma = window("b", "2026-11-03", "2026-11-21");
    const group: StudyEvent = { ...window("c", "2026-11-03", "2026-11-21"), id: "ilias:grp/1/registration", source: "ilias", category: "ilias",
      title: "Übung zur Beispielökonomik", place: "ILIAS-Kurs B110", registration: { kind: "course", from: "2026-11-03", until: "2026-11-21", registered: true } };
    delete (group as { course?: unknown }).course;
    const study: StudyData = {
      catalog: bundledCatalog(),
      calendar: publishedCalendar(),
      profile: { studyStart: "WS 2026/27", track: "economics", leaveSemesters: [] },
      modules: [],
      events: [group],
      eventStates: [{ eventId: ticked.id, done: true, hidden: false, updatedAt: 0 }],
      courses: [],
      courseWindows: [ticked, alma],
    };
    expect([...registeredWindows(study, TODAY)].sort()).toEqual([alma.id, ticked.id, group.id].sort());
  });
});
