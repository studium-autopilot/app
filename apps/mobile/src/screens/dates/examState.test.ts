import {
  bundledCatalog,
  moduleProcedureOf,
  type Exam,
  type Registration,
  type StudyEvent,
} from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { examPills, examRegistration, examResults } from "./examState";

function exam(date: string, code: string, overrides: Partial<Exam> = {}): Exam {
  const event = { id: `${code}-${date}`, title: `Klausur ${code}`, start: date } as StudyEvent;
  return {
    event,
    moduleCode: code,
    date,
    sitting: "main",
    interimTest: false,
    estimated: false,
    done: false,
    open: true,
    ...overrides,
  };
}

const window = (phase: Registration["phase"]): Registration => ({
  event: { id: "w" } as StudyEvent,
  from: "2026-12-07",
  until: "2027-01-18",
  phase,
  registered: false,
  eventIds: ["w"],
});

describe("examRegistration", () => {
  const read = "2026-12-10";

  it("takes Alma's word on the exam before the student's, never for an interim test, and flags missing only when open/closed & absent", () => {
    const s100 = exam("2027-02-08", "S100", { moduleStatus: "registered" });
    expect(examRegistration(s100, window("open"), { kind: "absent", on: read })).toMatchObject({
      registered: true,
      missing: false,
    });

    const b180 = exam("2027-01-30", "B180", { moduleStatus: "running" });
    const listed = { ...b180.event, alma: { entry: "B180", on: read, day: "2027-01-30" } };
    expect(examRegistration({ ...b180, event: listed }, window("open"), null)).toMatchObject({
      registered: true,
      alma: { kind: "registered", on: read },
      missing: false,
    });
    expect(
      examRegistration({ ...b180, event: listed, interimTest: true }, window("open"), { kind: "registered", on: read }),
    ).toMatchObject({ registered: false, alma: null });

    const refused = { ...s100.event, almaStatus: { entry: "S100", on: read, text: "nicht zugelassen" } };
    const refusal = examRegistration({ ...s100, event: refused }, window("open"), null);
    expect(refusal).toMatchObject({ registered: false, alma: { text: "nicht zugelassen" }, missing: false });
    expect(examPills(s100, "S100", refusal, undefined, undefined)).toEqual([
      { label: "nicht zugelassen", tone: "warn" },
    ]);

    const absent = { kind: "absent", on: read } as const;
    expect(examRegistration(b180, window("open"), absent).missing).toBe(true);
    expect(examRegistration(b180, window("closed"), absent).missing).toBe(true);
    expect(examRegistration(b180, window("upcoming"), absent).missing).toBe(false);
    expect(examRegistration(b180, window("open"), null).missing).toBe(false);
    expect(examRegistration(b180, null, absent).missing).toBe(false);
  });
});

describe("examResults", () => {
  it("attaches a module's result only to its latest written exam", () => {
    const main = exam("2027-02-06", "B110", { moduleStatus: "passed" });
    const resit = exam("2027-04-01", "B110", { moduleStatus: "passed", sitting: "resit" });
    const failed = exam("2027-02-10", "E101", { moduleStatus: "failed" });
    const running = exam("2027-01-30", "B180", { moduleStatus: "running" });
    expect([...examResults([main, failed, resit, running])]).toEqual([
      [resit.event.id, "passed"],
      [failed.event.id, "failed"],
    ]);
  });
});

describe("examPills", () => {
  const reg = { registered: false, alma: null, missing: false, window: null };

  it("warns on the final attempt using maxAttempts (2 on 2-attempt ordinances, default 3)", () => {
    const juraMax = moduleProcedureOf(bundledCatalog("nf-rechtswissenschaft-po2020"), "JURNF-A")?.retake.maxAttempts;
    const clMax = moduleProcedureOf(bundledCatalog("ba-computerlinguistik-po2014"), "ISCL-BA-01")?.retake.maxAttempts;
    expect(juraMax).toBe(2);
    expect(clMax).toBe(2);

    const openExam = exam("2027-02-06", "JURNF-A");
    expect(examPills(openExam, "Klausur", reg, undefined, 2, juraMax)).toEqual([{ label: "2. Versuch", tone: "warn" }]);
    expect(examPills(openExam, "Klausur", reg, undefined, 2, clMax)).toEqual([{ label: "2. Versuch", tone: "warn" }]);
    expect(examPills(openExam, "Klausur", reg, undefined, 2)).toEqual([{ label: "2. Versuch", tone: "neutral" }]);
    expect(examPills(openExam, "Klausur", reg, undefined, 3)).toEqual([{ label: "3. Versuch", tone: "warn" }]);
  });
});
