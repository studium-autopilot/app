import { describe, expect, it } from "vitest";
import { deadline, eventState, profile, state, studyData } from "../testFixtures";
import { dashboardTiles } from "../view/dashboard";
import { deadlines, deadlinesBetween } from "./deadlines";
import { registrationRow, registrations } from "./registrations";

const today = "2026-10-18";

describe("deadlines", () => {
  it("orders open/running deadlines by keyDate, skips done/hidden/past, and filters by Orientierungsprüfung cohort & planned modules", () => {
    const events = [
      deadline("2026-10-12", "Belegung läuft", { end: "2026-10-25", endMinute: 1020 }),
      deadline("2026-10-18", "Heute"),
      deadline("2026-12-07", "Prüfungsanmeldung", { end: "2026-12-21" }),
      deadline("2026-10-16", "Abgehakt", { id: "central:done" }),
      deadline("2026-10-10", "Vorbei"),
      deadline("2026-10-20", "Ausgeblendet", { id: "central:hidden" }),
    ];
    const data = studyData({
      events,
      eventStates: [eventState("central:done", { done: true }), eventState("central:hidden", { hidden: true })],
    });
    const list = deadlines(data, today);
    expect(list.map((d) => d.event.title)).toEqual(["Heute", "Belegung läuft", "Prüfungsanmeldung"]);
    expect(list[1]).toMatchObject({ running: true, keyDate: "2026-10-25", keyMinute: 1020 });
    expect(deadlines(data, today, 30).map((d) => d.event.title)).toEqual(["Heute", "Belegung läuft"]);

    const cohort = deadline("2028-09-30", "Orientierungsprüfung", { orientationCohort: "WS 2026/27" });
    expect(deadlines(studyData({ events: [cohort], profile: profile({ studyStart: "SS 2027" }) }), today)).toHaveLength(
      0,
    );
    expect(
      deadlines(studyData({ events: [deadline("2026-11-02", "E313", { moduleCode: "E313" })] }), today),
    ).toHaveLength(0);
    expect(
      deadlines(
        studyData({
          events: [deadline("2026-11-02", "E313", { moduleCode: "E313" })],
          modules: [state("E313", { status: "planned" })],
        }),
        today,
      ),
    ).toHaveLength(1);

    const win = studyData({ events: [deadline("2027-03-01", "Rückmeldung", { end: "2027-03-09", endMinute: 720 })] });
    expect(deadlinesBetween(win, "2026-11-18", "2027-03-08", "2027-03-14", "2027-03-10")[0]?.running).toBe(false);
  });

  it("names first what closes first: a window opening tomorrow is due on its last day (UI review 22.12.)", () => {
    const events = [
      deadline("2027-01-15", "Rückmeldung", { end: "2027-02-15" }),
      deadline("2026-12-07", "Prüfungsanmeldung", { end: "2027-01-18" }),
    ];
    const data = studyData({ events });
    expect(deadlines(data, "2027-01-14").map((d) => [d.event.title, d.keyDate, d.running])).toEqual([
      ["Prüfungsanmeldung", "2027-01-18", true],
      ["Rückmeldung", "2027-02-15", false],
    ]);
    expect(dashboardTiles(data, "2027-01-14").nextDeadline?.event.title).toBe("Prüfungsanmeldung");
    expect(dashboardTiles(data, "2027-01-19").nextDeadline).toMatchObject({ running: true, daysUntil: 27 });
  });
});

describe("registrations", () => {
  it("classifies open/upcoming/closed phases, deduplicates talk + Anmeldefrist pairs, and shares ticks across a course's windows", () => {
    const talk = deadline("2027-03-19", "Vortrag Hafenökonomik", {
      category: "event",
      registration: { from: "2027-03-01" },
    });
    const start = deadline("2027-03-01", "Anmeldestart Vortrag Hafenökonomik", {
      registration: { from: "2027-03-01", fromMinute: 720 },
    });
    const entry = deadline("2027-03-01", "Anmeldefrist Vortrag Hafenökonomik", {
      registration: { from: "2027-03-01", until: "2027-03-10" },
    });
    const data = studyData({ events: [talk, start, entry] });
    expect(
      registrations(data, "2027-03-05", { horizon: "2027-03-31" }).map((r) => [
        r.event.id,
        r.phase,
        r.closes,
        r.eventIds.length,
      ]),
    ).toEqual([[talk.id, "open", "2027-03-10", 3]]);
    expect(registrationRow(data, "2027-03-11", start.id)).toMatchObject({ phase: "closed", closes: "2027-03-10" });

    const p1 = deadline("2026-08-01", "Brand", {
      id: "central:e/p1",
      moduleCode: "B321",
      end: "2026-10-11",
      place: "Alma",
      registration: { kind: "course", from: "2026-08-01", until: "2026-10-11" },
      enrollsIn: { semester: "WS 2026/27", title: "Brand" },
    });
    const p2 = deadline("2026-10-20", "Belegfrist Brand", {
      id: "central:e/p2",
      moduleCode: "B321",
      end: "2026-10-30",
      place: "Alma",
      registration: { kind: "course", from: "2026-10-20", until: "2026-10-30" },
      enrollsIn: { semester: "WS 2026/27", title: "Brand" },
    });
    const ticked = studyData({
      events: [p2],
      courseWindows: [p1],
      eventStates: [eventState(p1.id, { done: true })],
      modules: [state("B321", { status: "planned" })],
    });
    expect(
      registrations(ticked, today, { horizon: "2027-03-31", closedSince: "2026-08-01" }).every((r) => r.registered),
    ).toBe(true);
    expect(deadlines(ticked, today)).toEqual([]);
  });
});
