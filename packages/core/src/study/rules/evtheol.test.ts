/**
 * Evangelische Theologie as a Lehramt subject (B.Ed. 2015 as amended 2018, M.Ed. 2018), each part on its own with invented
 * students: a complete plan passes, a typical mistake fails, and a small transcript gives the Fachnote worked out by hand.
 */
import { describe, expect, it } from "vitest";
import bedJson from "../../../data/catalogs/bed-evangelische-theologie-po2015.json";
import medJson from "../../../data/catalogs/med-evangelische-theologie-po2018.json";
import type { ModuleState } from "../plan/status";
import { studyRulesOf } from "../regulations/registry";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import type { ProgrammeCatalog } from "./types";

const bed = bedJson as unknown as ProgrammeCatalog;
const med = medJson as unknown as ProgrammeCatalog;

const planned = (code: string): ModuleState => ({ code, status: "planned" });
const passed = (code: string, grade?: number): ModuleState => ({ code, status: "passed", ...(grade !== undefined ? { grade } : {}) });

describe("B.Ed. Evangelische Theologie, PO 2015 as amended 2018", () => {
  const rest = ["EVTH-B5", "EVTH-B6d", "EVTH-B7"];

  it("passes three disciplines with the Proseminararbeit and one with the Vorlesungsprüfung, 81 CP", () => {
    const check = planCheck(bed, ["EVTH-B1a", "EVTH-B2a", "EVTH-B3a", "EVTH-B4b", ...rest].map(planned), [], "withoutThesis");
    expect(check.ok).toBe(true);
    expect(check.sums[0]).toMatchObject({ ects: 51, ok: true });
    expect(planCheck(bed, ["EVTH-B1a", "EVTH-B2a", "EVTH-B3a", "EVTH-B4b", ...rest, "EVTH-B8"].map(planned), [], "withThesis").ok).toBe(true);
  });

  it("fails with two Vorlesungsprüfungen: the four disciplines make 50 CP, not 51", () => {
    const check = planCheck(bed, ["EVTH-B1a", "EVTH-B2a", "EVTH-B3b", "EVTH-B4b", ...rest].map(planned), [], "withoutThesis");
    expect(check.sums[0]).toMatchObject({ ects: 50, ok: false });
    expect(check.ok).toBe(false);
  });

  it("weights all graded modules by their CP, without the thesis, cut to one decimal", () => {
    const transcript = [
      passed("EVTH-B1a", 1.3),
      passed("EVTH-B2a", 2.0),
      passed("EVTH-B3a", 1.7),
      passed("EVTH-B4b", 2.3),
      passed("EVTH-B5", 1.0),
      passed("EVTH-B6d", 2.7),
      passed("EVTH-B7", 1.3),
      passed("EVTH-B8", 5.0),
    ];
    // (13 · (1,3 + 2,0 + 1,7) + 12 · 2,3 + 8 · 1,0 + 13 · 2,7 + 9 · 1,3) / 81 = (65 + 27,6 + 8 + 35,1 + 11,7) / 81 = 147,4 / 81
    // = 1,819…, cut to 1,8.
    const grade = overallGrade(bed, transcript, "withThesis");
    expect(grade.missing).toEqual([]);
    expect(grade.grade).toBe(1.8);
  });

  it("allows M1 and M2 of the M.Ed. in advance, 20 CP", () => {
    expect(studyRulesOf("bed-evangelische-theologie-po2015")?.additional?.maxEcts).toBe(20);
  });
});

describe("M.Ed. Evangelische Theologie, PO 2018", () => {
  it("passes M1 to M3, with the Masterarbeit where it is written here", () => {
    expect(planCheck(med, ["EVTH-M1", "EVTH-M2", "EVTH-M3"].map(planned), [], "withoutThesis").ok).toBe(true);
    expect(planCheck(med, ["EVTH-M1", "EVTH-M2", "EVTH-M3", "EVTH-M4"].map(planned), [], "withThesis").ok).toBe(true);
  });

  it("weights the modules by their CP without the Masterarbeit, cut to one decimal", () => {
    const transcript = [passed("EVTH-M1", 1.7), passed("EVTH-M2", 2.3), passed("EVTH-M3", 1.0), passed("EVTH-M4", 4.0)];
    // (10 · 1,7 + 10 · 2,3 + 8 · 1,0) / 28 = 48 / 28 = 1,714…, cut to 1,7.
    expect(overallGrade(med, transcript, "withThesis").grade).toBe(1.7);
  });
});
