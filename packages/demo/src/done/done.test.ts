import {
  bundledCatalog, ectsSummary, publishedCalendar, readCentralFile, registrations, semesterModules, studyProgress, targetOutlook,
  type Clock, type IsoDate, type StudyData,
} from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import angebote from "../../data/central-v1/angebote.json";
import termine from "../../data/central-v1/termine.json";
import { demoUserData } from "../student/userData";
import { almaOf, demoVariantOf } from "../variant";
import { DONE_DEMO, doneVariantOf } from "./index";

// Monday, 16.11.2026, 14:00 in Berlin, the map's day; and a day in the summer semester after.
const clock: Clock = { now: () => Date.UTC(2026, 10, 16, 13, 0) };
const inSummer: Clock = { now: () => Date.UTC(2027, 4, 12, 8, 0) };
const catalog = bundledCatalog();

function studyOf(at: Clock): StudyData {
  const data = demoUserData(at, DONE_DEMO);
  const events = ["termine.json", "angebote.json"].flatMap((name) => {
    const read = readCentralFile(name as "termine.json", name === "termine.json" ? termine : angebote, () => true);
    return read.ok ? read.data : [];
  });
  return {
    catalog, calendar: publishedCalendar(), profile: data.profile, modules: data.moduleStates, courses: data.courses, events,
    eventStates: data.eventStates,
  };
}

describe("the finished student", () => {
  it("is asked for by the web build's saStudent=done alone, never as a value of saDemo", () => {
    expect(doneVariantOf("done")).toBe(DONE_DEMO);
    for (const value of ["Done", "done ", "1", null]) expect(doneVariantOf(value)).toBeNull();
    expect(demoVariantOf("done")).toBeNull();
  });

  for (const [when, at, today, semester] of [
    ["in the winter", clock, "2026-11-16", 7],
    ["in the summer", inSummer, "2027-05-12", 7],
  ] as const) {
    it(`has every ECTS of the regulations, the regular study time over and the forecast in it, ${when}`, () => {
      const study = studyOf(at);
      expect(ectsSummary(study, today)).toMatchObject({ earned: 180, total: 180 });
      const progress = studyProgress(study, today);
      expect(progress.afterEnd).toBe(true);
      expect(progress.journey.forecast.kind).toBe("onTrack");
      expect(progress.timeline.current.studySemester).toBe(semester);
    });
  }

  it("has no module left this semester, so Lernplan has nothing to plan", () => {
    expect(semesterModules(studyOf(clock), "2026-11-16")).toEqual([]);
  });

  it("reached the Zielnote 2,0, and would not have reached 1,7", () => {
    const study = studyOf(clock);
    expect(targetOutlook(catalog, study.modules, study.profile.track, 2.0, study.courses)).toEqual({ kind: "done", reached: true });
    expect(targetOutlook(catalog, study.modules, study.profile.track, 1.7, study.courses)).toEqual({ kind: "done", reached: false });
  });

  it("hid every registration window of the central data and books no course in Alma, so Anmeldungen is empty", () => {
    const today: IsoDate = "2026-11-16";
    const study = studyOf(clock);
    const all = registrations({ ...study, eventStates: [] }, today, { horizon: "2027-03-31", closedSince: "2026-10-01" });
    expect(all.length).toBeGreaterThan(10);
    expect(registrations(study, today, { horizon: "2027-03-31", closedSince: "2026-10-01" })).toEqual([]);
    expect(study.eventStates.map((state) => state.eventId)).toContain("ilias:grp/5310162/registration");
    expect(almaOf(DONE_DEMO)).toEqual({ extra: [], exceptions: [], empty: true });
  });

  // docs/demo.md › Finished study: the app shows these to a student who passed the modules; whether it should is open, and the
  // map's `anm-empty` says the fixture hides them, so it can't read as what a finished student sees.
  it("hides, among the rest, the tutorial sign-ups of five modules it passed, which the app would show it", () => {
    const study = studyOf(clock);
    const shown = registrations({ ...study, eventStates: [] }, "2026-11-16", { horizon: "2027-03-31", closedSince: "2026-10-01" });
    const passed = new Set(study.modules.filter((state) => state.status === "passed").map((state) => state.code));
    const ofPassed = shown.flatMap((r) => (r.event.moduleCode !== undefined && passed.has(r.event.moduleCode) ? [r.event.moduleCode] : []));
    expect(ofPassed.sort()).toEqual(["B110", "B180", "E101", "S100", "S110"]);
    expect(shown.filter((r) => r.event.moduleCode !== undefined).every((r) => passed.has(r.event.moduleCode as string))).toBe(true);
  });

  it("has nothing of the normal student's own: no to-dos, dates, ticks, decks, ratings or group choices", () => {
    const data = demoUserData(clock, DONE_DEMO);
    expect([data.todos, data.events, data.ticks, data.decks, data.learningEvents, data.groupChoices, data.ownLists]).toEqual([[], [], [], [], [], [], []]);
  });
});
