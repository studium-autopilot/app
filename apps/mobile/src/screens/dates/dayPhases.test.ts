import { publishedCalendar, type SemesterCalendar, type StudyEvent } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { dayPhases, isPhase, lectureFreeWord } from "./dayPhases";

const event = (id: string, patch: Partial<StudyEvent>): StudyEvent =>
  ({ id, source: "central", title: id, category: "event", start: "2027-01-01", optional: false, estimated: false, resit: false, interimTest: false, cancelled: false, ...patch }) as StudyEvent;

const calendar: SemesterCalendar = publishedCalendar();
// Shaped like the central data of 22.11.2026 (invented ids): the two exam periods of WS 2026/27, the Weihnachtspause.
const main = event("Klausurphase Haupttermin WS 2026/27", { category: "exam", start: "2027-01-29", end: "2027-02-13" });
const resit = event("Nachholtermin WS 2026/27", { category: "exam", start: "2027-03-30", end: "2027-04-10", estimated: true, resit: true });
const pause = event("Weihnachtspause", { category: "lectureFree", start: "2026-12-23", end: "2027-01-06" });
const exam = event("Klausur S100 Mathe", { category: "exam", start: "2027-02-08", moduleCode: "S100" });

// Philip, 22.11.: "Termine Bildschirm soll klausuren und semesterferien eindeutig darstellen."
describe("dayPhases", () => {
  const phases = dayPhases([main, resit, pause, exam], calendar);

  it("lays the exam period under its days, estimated where its entry is, and never a module's exam", () => {
    expect(phases.phaseOn("2027-02-01")).toEqual({ kind: "examPeriod", label: "Klausurphase Haupttermin WS 2026/27", estimated: false });
    expect(phases.phaseOn("2027-04-01")).toEqual({ kind: "examPeriod", label: "Nachholtermin WS 2026/27", estimated: true });
    expect([main, resit, pause].every(isPhase)).toBe(true);
    expect(isPhase(exam)).toBe(false);
  });

  it("names a break by its entry, and the weeks between two lecture periods, which no entry covers, from the calendar", () => {
    expect(phases.phaseOn("2026-12-28")).toEqual({ kind: "lectureFree", label: "Weihnachtspause", estimated: false });
    expect(phases.phaseOn("2027-03-01")).toEqual({ kind: "lectureFree", label: "Vorlesungsfrei", estimated: false });
    expect(phases.phaseOn("2027-04-11")).toEqual({ kind: "lectureFree", label: "Vorlesungsfrei", estimated: false });
    expect(phases.phaseOn("2027-04-12")).toBeNull();
    expect(phases.phaseOn("2026-11-16")).toBeNull();
  });

  it("puts the exam period over the lecture-free days it lies in, which stay lecture-free", () => {
    expect(phases.phaseOn("2027-02-08")?.kind).toBe("examPeriod");
    expect(phases.lectureFree("2027-02-08")?.label).toBe("Vorlesungsfrei");
    expect(phases.lectureFree("2027-02-05")).toBeNull();
  });

  it("names a day off or a hidden break as the calendar does", () => {
    expect(dayPhases([], calendar).phaseOn("2026-12-28")).toEqual({ kind: "lectureFree", label: "Weihnachtspause", estimated: false });
    expect(phases.phaseOn("2026-11-01")).toEqual({ kind: "lectureFree", label: "Allerheiligen", estimated: false });
  });

  it("names an estimated break by its kind and keeps it estimated: WS 2029/30 is not published", () => {
    expect(phases.phaseOn("2029-12-27")).toEqual({ kind: "lectureFree", label: "Weihnachtspause", estimated: true });
    expect(phases.phaseOn("2030-03-01")).toEqual({ kind: "lectureFree", label: "Vorlesungsfrei", estimated: true });
  });
});

describe("lectureFreeWord", () => {
  const phases = dayPhases([main, pause], calendar);

  it("tells the selected day's head that it has no lectures, unless a row under it names the break", () => {
    expect(lectureFreeWord("2027-03-01", [], phases)).toBe("vorlesungsfrei");
    expect(lectureFreeWord("2027-02-08", [main], phases)).toBe("vorlesungsfrei");
    expect(lectureFreeWord("2026-12-28", [pause], phases)).toBeNull();
    expect(lectureFreeWord("2026-11-16", [], phases)).toBeNull();
  });

  it("says where only an estimate frees the day", () => {
    expect(lectureFreeWord("2030-03-01", [], phases)).toBe("vorlesungsfrei (geschätzt)");
  });

  it("names a day by the semester calendar's name, which no row under the head gives", () => {
    // Review 22.11.: where the band had no room for "Ostermontag" or on a phone's rail, the head said only "vorlesungsfrei".
    expect(lectureFreeWord("2028-04-17", [], phases)).toBe("Ostermontag");
    expect(lectureFreeWord("2028-04-14", [], phases)).toBe("Karfreitag");
    expect(lectureFreeWord("2026-11-01", [], phases)).toBe("Allerheiligen");
    expect(lectureFreeWord("2030-04-22", [], phases)).toBe("Ostermontag (geschätzt)");
    expect(lectureFreeWord("2029-12-27", [], phases)).toBe("Weihnachtspause (geschätzt)");
  });
});
