import { describe, expect, it } from "vitest";
import type { Exam, ModuleState, StudyEvent } from "@studium-autopilot/core";
import { headlineLeads, moduleHeadline, statusInHeader } from "./moduleHeadline";

const event: StudyEvent = {
  id: "e", source: "central", title: "Klausur", category: "exam", start: "2027-02-08", moduleCode: "E101", optional: false, estimated: false, resit: false, interimTest: false, cancelled: false,
};
const exam: Exam = { event, moduleCode: "E101", date: "2027-02-08", sitting: "main", interimTest: false, estimated: false, done: false, open: true };
const state = (fields: Partial<ModuleState>): ModuleState => ({ code: "E101", status: "open", ...fields });

describe("module headline", () => {
  it("leads a done module with its grade; without one the status says it", () => {
    expect(moduleHeadline(state({ status: "passed", grade: 2.3 }), exam, true, false)).toEqual({ kind: "grade", grade: 2.3 });
    expect(moduleHeadline(state({ status: "passed" }), null, true, false)).toEqual({ kind: "none" });
    expect(moduleHeadline(state({ status: "recognised", grade: 1.7 }), null, true, false)).toEqual({ kind: "grade", grade: 1.7 });
  });

  it("leads an open module with its exam, also a failed one with its resit", () => {
    expect(moduleHeadline(state({ status: "registered" }), exam, true, true)).toEqual({ kind: "exam", exam });
    expect(moduleHeadline(state({ status: "failed" }), exam, true, true)).toEqual({ kind: "exam", exam });
    expect(moduleHeadline(undefined, exam, true, true)).toEqual({ kind: "exam", exam });
  });

  it("names the planned semester of a module that doesn't run, before an exam without a date", () => {
    expect(moduleHeadline(state({ status: "planned", plannedSemester: "SS 2027" }), null, true, false)).toEqual({ kind: "planned", semester: "SS 2027" });
    expect(moduleHeadline(state({ status: "planned", plannedSemester: "SS 2027" }), null, true, true)).toEqual({ kind: "pending" });
  });

  it("says nothing for a module without exam and plan", () => {
    expect(moduleHeadline(state({}), null, false, false)).toEqual({ kind: "none" });
    expect(moduleHeadline(state({}), null, true, true)).toEqual({ kind: "pending" });
  });

  it("ends the header's line in the status only where it says what the student did or has to do", () => {
    expect(statusInHeader("running", { kind: "exam", exam })).toBe(false);
    expect(statusInHeader("running", { kind: "none" })).toBe(false);
    expect(statusInHeader("registered", { kind: "exam", exam })).toBe(true);
    expect(statusInHeader("failed", { kind: "exam", exam })).toBe(true);
    expect(statusInHeader("open", { kind: "pending" })).toBe(true);
    expect(statusInHeader("passed", { kind: "grade", grade: 2.3 })).toBe(true);
    // "Geplant für SS 2027" says it already; a planned module with an exam ahead says both.
    expect(statusInHeader("planned", { kind: "planned", semester: "SS 2027" })).toBe(false);
    expect(statusInHeader("planned", { kind: "exam", exam })).toBe(true);
  });

  it("lets an exam lead the page only from three weeks before it, a grade always", () => {
    // The exam is on 08.02.2027.
    expect(headlineLeads({ kind: "exam", exam }, "2026-11-30")).toBe(false);
    expect(headlineLeads({ kind: "exam", exam }, "2027-01-17")).toBe(false);
    expect(headlineLeads({ kind: "exam", exam }, "2027-01-18")).toBe(true);
    expect(headlineLeads({ kind: "exam", exam }, "2027-02-08")).toBe(true);
    expect(headlineLeads({ kind: "exam", exam }, "2027-02-09")).toBe(false);
    expect(headlineLeads({ kind: "grade", grade: 2.3 }, "2026-11-30")).toBe(true);
    expect(headlineLeads({ kind: "pending" }, "2026-11-30")).toBe(false);
    expect(headlineLeads({ kind: "planned", semester: "SS 2027" }, "2026-11-30")).toBe(false);
    expect(headlineLeads({ kind: "none" }, "2026-11-30")).toBe(false);
  });
});
