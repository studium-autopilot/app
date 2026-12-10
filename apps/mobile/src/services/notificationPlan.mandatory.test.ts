// What rings since the deep dive of 22.11.: mandatory dates only, exams the student writes, periods counted to their end.
import { describe, expect, it } from "vitest";
import { berlinToUtc, bundledCatalog, publishedCalendar, type StudyData, type StudyEvent } from "@studium-autopilot/core";
import { planNotifications } from "./notificationPlan";
import { notificationText } from "./notificationText";

const NOW = berlinToUtc("2026-11-22", 600);

function central(fields: Partial<StudyEvent> & Pick<StudyEvent, "id" | "title" | "category" | "start">): StudyEvent {
  return { source: "central", topic: "required", optional: false, estimated: false, resit: false, interimTest: false, cancelled: false, ...fields };
}

function data(events: StudyEvent[], studyStart = "WS 2026/27"): StudyData {
  return {
    catalog: bundledCatalog(),
    calendar: publishedCalendar(),
    profile: { studyStart, track: "economics", leaveSemesters: [] },
    modules: [],
    events,
    eventStates: [],
    courses: [],
  };
}

const plan = (events: StudyEvent[], studyStart?: string) => planNotifications(data(events, studyStart), "2026-11-22", NOW);
const texts = (events: StudyEvent[]) => plan(events).map((p) => [p.kind, p.at, notificationText(p).title, notificationText(p).body]);

describe("only mandatory dates ring", () => {
  it("never rings a voluntary sign-up or an offer of a followed group, whatever its kind", () => {
    const offers = [
      central({ id: "central:athene", title: "Erfundenes Mentoring: Anmeldung (freiwillig)", category: "deadline", start: "2026-10-27", end: "2026-11-30", topic: "engagement", optional: true, registration: { kind: "course", from: "2026-10-27", until: "2026-11-30" } }),
      central({ id: "central:vortrag", title: "Erfundener Vortrag über Steuern", category: "event", start: "2026-12-01", topic: "engagement", registration: { until: "2026-11-28" } }),
      central({ id: "central:erasmus", title: "Erfundene Auslandsbewerbung", category: "deadline", start: "2026-12-15", topic: "scholarshipsAbroad" }),
      central({ id: "central:pflicht-freiwillig", title: "Erfundener Workshop (freiwillig)", category: "deadline", start: "2026-12-10", optional: true }),
    ];
    expect(plan(offers)).toEqual([]);
    const required = central({ id: "central:pruefungsanmeldung", title: "Prüfungsanmeldung Haupttermin", category: "deadline", start: "2026-12-07", end: "2027-01-18", registration: { kind: "exam", from: "2026-12-07", until: "2027-01-18" } });
    expect(plan([...offers, required]).map((p) => p.event.id)).toEqual(Array(3).fill(required.id));
  });

  it("rings a first-semester exam for a first-semester student only, not for one two semesters on", () => {
    const klausur = central({ id: "central:klausur", title: "Klausur B110 BWL", category: "exam", start: "2027-02-06", startMinute: 600, moduleCode: "B110" });
    expect(plan([klausur]).map((p) => p.kind)).toEqual(["exam-week", "exam-eve"]);
    expect(plan([klausur], "WS 2025/26")).toEqual([]);
  });
});

describe("a period counts to its end", () => {
  // Deep dive 22.11.: "Rückmeldung" (15.01.–15.02., Ausschlussfrist) rang "Frist morgen" on 14.01., the day before it opened.
  it("rings a long period when it opens, a week before its end and the evening before, never the day before it opens", () => {
    const rueckmeldung = central({ id: "central:rueckmeldung", title: "Rückmeldung für das SS 2027", category: "deadline", start: "2027-01-15", end: "2027-02-15" });
    expect(texts([rueckmeldung])).toEqual([
      ["deadline-open", berlinToUtc("2027-01-15", 9 * 60), "Frist läuft", "Rückmeldung für das SS 2027: ab heute, bis Mo 15.02."],
      ["deadline-week", berlinToUtc("2027-02-08", 18 * 60), "Frist endet in einer Woche", "Rückmeldung für das SS 2027: bis Mo 15.02."],
      ["deadline-eve", berlinToUtc("2027-02-14", 18 * 60), "Frist morgen", "Rückmeldung für das SS 2027 morgen"],
    ]);
  });

  it("rings a short period with its end time when it opens, the evening before its end and that morning", () => {
    const blatt = central({ id: "central:blatt", title: "B110 BWL: Abgabe Tutoriumsblatt III", category: "deadline", start: "2026-11-29", end: "2026-12-01", endMinute: 720, moduleCode: "B110" });
    expect(texts([blatt])).toEqual([
      ["deadline-open", berlinToUtc("2026-11-29", 9 * 60), "Frist läuft", "B110 BWL: Abgabe Tutoriumsblatt III: ab heute, bis Di 01.12., 12:00"],
      ["deadline-eve", berlinToUtc("2026-11-30", 18 * 60), "Frist morgen", "B110 BWL: Abgabe Tutoriumsblatt III morgen, 12:00"],
      ["deadline-day", berlinToUtc("2026-12-01", 8 * 60), "Frist heute", "B110 BWL: Abgabe Tutoriumsblatt III heute, 12:00"],
    ]);
  });

  it("rings a registration window longer than two weeks a week before it closes too", () => {
    const anmeldung = central({ id: "central:anmeldung", title: "Prüfungsanmeldung Haupttermin", category: "deadline", start: "2026-12-07", end: "2027-01-18", registration: { kind: "exam", from: "2026-12-07", until: "2027-01-18" } });
    expect(texts([anmeldung]).map(([kind, at, title]) => [kind, at, title])).toEqual([
      ["registration-open", berlinToUtc("2026-12-07", 9 * 60), "Anmeldung offen"],
      ["registration-week", berlinToUtc("2027-01-11", 18 * 60), "Anmeldung endet in einer Woche"],
      ["registration-eve", berlinToUtc("2027-01-17", 18 * 60), "Anmeldung endet morgen"],
    ]);
  });
});
