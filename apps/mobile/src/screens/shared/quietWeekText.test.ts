import type { EmptyWeek, QuietWeek, StudyEvent } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { quietWeekText, repeatsHeading } from "./quietWeekText";

const today = "2026-11-18";
const quiet = (overrides: Partial<QuietWeek> = {}): QuietWeek => ({ examPeriod: null, lecturesFrom: { date: "2027-04-12", estimated: false }, nextTeachingWeek: null, ...overrides });

describe("a week without sessions in the week card's words", () => {
  it("says when lectures begin again after a lecture-free week (it said only \"vorlesungsfrei\", Philip 18.11.)", () => {
    expect(quietWeekText({ kind: "lectureFree" }, quiet(), today)).toEqual({ title: "Vorlesungsfrei", meta: "Vorlesungen ab Mo 12.04." });
  });

  it("names the exam period the week lies in, estimated as the semester strip marks it", () => {
    const resit = { semester: "WS 2026/27", sitting: "resit", start: "2027-03-30", end: "2027-04-10", estimated: true } as const;
    expect(quietWeekText({ kind: "lectureFree" }, quiet({ examPeriod: resit }), today).meta).toBe(
      "Prüfungsphase Nachholtermin 30.03. – 10.04. (geschätzt) · Vorlesungen ab Mo 12.04.",
    );
  });

  it("flags a lecture start the university hasn't published", () => {
    expect(quietWeekText({ kind: "lectureFree" }, quiet({ lecturesFrom: { date: "2027-04-12", estimated: true } }), today).meta).toBe("Vorlesungen ab Mo 12.04. (geschätzt)");
  });

  it("names a break with its dates, before the lectures their start, and a week without a timetable as such", () => {
    const christmas = { kind: "christmas", name: "Weihnachtspause", start: "2026-12-23", end: "2027-01-06", estimated: false } as const;
    expect(quietWeekText({ kind: "break", break: christmas }, quiet(), today)).toEqual({ title: "Weihnachtspause", meta: "23.12. – 06.01." });
    expect(quietWeekText({ kind: "beforeLectures", lectureStart: "2026-10-12" }, quiet(), "2026-10-01")).toEqual({ title: "Vorlesungen ab Mo 12.10.", meta: "" });
    expect(quietWeekText({ kind: "noSessions" }, quiet(), today)).toEqual({ title: "Keine Lehrveranstaltungen", meta: "" });
  });

  it("names an estimated break by its kind, as Termine's month does: an estimated Pfingstpause said \"Vorlesungsfrei\"", () => {
    const whitsun = { kind: "whitsun", start: "2030-06-10", end: "2030-06-15", estimated: true } as const;
    expect(quietWeekText({ kind: "break", break: whitsun }, quiet(), today).title).toBe("Pfingstpause");
  });
});

describe("the break's own entry under its heading", () => {
  const christmas: EmptyWeek = { kind: "break", break: { kind: "christmas", name: "Weihnachtspause", start: "2026-12-23", end: "2027-01-06", estimated: false } };
  const entry = (patch: Partial<StudyEvent>) => ({ title: "Weihnachtspause", category: "lectureFree", start: "2026-12-23", end: "2027-01-06", ...patch }) as StudyEvent;

  it("gets no row: \"Weihnachtspause · 23.12. – 06.01.\" and then \"Weihnachtspause · läuft · bis Mi 06.01.\" said it twice (re-review 18.11.)", () => {
    expect(repeatsHeading(entry({}), christmas)).toBe(true);
  });

  it("keeps an entry with other days, one of another kind, and every entry of a week that isn't a break", () => {
    expect(repeatsHeading(entry({ end: "2027-01-08" }), christmas)).toBe(false);
    expect(repeatsHeading(entry({ category: "event" }), christmas)).toBe(false);
    expect(repeatsHeading(entry({}), { kind: "lectureFree" })).toBe(false);
  });
});
