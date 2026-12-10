import type { Exam, ExamPeriod, Registration, RegistrationPhase, StudyEvent } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { seasonAction, type ActionPeriod } from "./seasonAction";

const MAIN: ExamPeriod = { semester: "WS 2026/27", sitting: "main", start: "2027-01-29", end: "2027-02-13", estimated: false };
const RESIT: ExamPeriod = { semester: "WS 2026/27", sitting: "resit", start: "2027-03-30", end: "2027-04-10", estimated: true };

function window(phase: RegistrationPhase, estimated = false): Registration {
  const event = { id: "w", title: "Prüfungsanmeldung", start: "2026-12-07", estimated } as StudyEvent;
  return { event, from: "2026-12-07", until: "2027-01-18", closes: "2027-01-18", phase, registered: false, eventIds: ["w"] };
}

function exam(date: string, code: string): Exam {
  const event = { id: `${code}-${date}`, title: `Klausur ${code}`, start: date } as StudyEvent;
  return { event, moduleCode: code, date, sitting: "main", interimTest: false, estimated: false, done: false, open: true };
}

const name = (e: Exam) => `${e.moduleCode} Modul`;
const periods = (registration: Registration | null, unregistered = 2): ActionPeriod[] => [
  { period: MAIN, registration, unregistered },
  { period: RESIT, registration: null, unregistered: 0 },
];

describe("seasonAction", () => {
  const b290 = exam("2026-12-26", "B290");

  it("names the registration still needed before the next exam, not the next date of the list (review 05.12.)", () => {
    expect(seasonAction(periods(window("upcoming")), b290, name, "2026-12-05")).toEqual({ text: "Anmeldung ab Mo 07.12.", warn: false });
    expect(seasonAction(periods(window("upcoming", true)), b290, name, "2026-12-05")?.text).toBe("Anmeldung ab Mo 07.12. · geschätzt");
  });

  it("counts a running registration's exams still to register and its days, to the day it ends (grader C, 06.12.)", () => {
    const b180 = exam("2027-01-30", "B180");
    expect(seasonAction(periods(window("open")), b180, name, "2027-01-12")).toEqual({ text: "2 Prüfungen nicht angemeldet · noch 6 Tage", warn: true });
    expect(seasonAction(periods(window("open"), 1), b180, name, "2027-01-17")?.text).toBe("1 Prüfung nicht angemeldet · noch 1 Tag");
    expect(seasonAction(periods(window("open")), b180, name, "2027-01-18")?.text).toBe("2 Prüfungen nicht angemeldet · nur noch heute");
  });

  it("is amber only while the registration ends within 7 days (review 06.12.: amber for a window opening in two days)", () => {
    const b180 = exam("2027-01-30", "B180");
    const warn = (today: string, phase: Registration["phase"] = "open") => seasonAction(periods(window(phase)), b180, name, today)?.warn;
    expect([warn("2027-01-10"), warn("2027-01-11"), warn("2027-01-12"), warn("2027-01-18")]).toEqual([false, true, true, true]);
    expect(warn("2026-12-05", "upcoming")).toBe(false);
    expect(seasonAction(periods(null, 0), null, name, "2027-02-20")?.warn).toBe(false);
  });

  it("names the next exam when nothing needs registering, or when a window opens only after it", () => {
    expect(seasonAction(periods(window("open"), 0), b290, name, "2026-12-10")).toEqual({ text: "B290 Modul in 16 Tagen", warn: false });
    expect(seasonAction(periods(window("closed")), b290, name, "2026-12-10")?.text).toBe("B290 Modul in 16 Tagen");
    expect(seasonAction(periods(window("upcoming")), exam("2026-12-06", "B290"), name, "2026-12-03")?.text).toBe("B290 Modul in 3 Tagen");
  });

  it("puts an exam today or tomorrow before a running registration", () => {
    expect(seasonAction(periods(window("open")), exam("2027-01-12", "S100"), name, "2027-01-12")?.text).toBe("S100 Modul heute");
    expect(seasonAction(periods(window("open")), exam("2027-01-13", "S100"), name, "2027-01-12")?.text).toBe("S100 Modul morgen");
  });

  it("puts a registration that ends today before an exam tomorrow (review W2: X100 morgen hid the last day to register)", () => {
    expect(seasonAction(periods(window("open")), exam("2027-01-19", "X100"), name, "2027-01-18")).toEqual({ text: "2 Prüfungen nicht angemeldet · nur noch heute", warn: true });
    expect(seasonAction(periods(window("open")), exam("2027-01-18", "X100"), name, "2027-01-18")?.text).toBe("X100 Modul heute");
  });

  it("with nothing to write, names the next exam period, and says so when it is estimated", () => {
    expect(seasonAction(periods(null, 0), null, name, "2027-02-20")).toEqual({ text: "Nachholtermin ab Di 30.03. · geschätzt", warn: false });
    expect(seasonAction(periods(null, 0), null, name, "2027-04-20")).toBeNull();
  });
});
