/**
 * The faculty's wave-1 Masters with invented students: M.A. Peace Research and International Relations (PO 2024), the Master of
 * Public Policy and Social Change (PO 2022) and M.A. Empirische Kulturwissenschaft (PO 2024). A complete plan passes, a typical
 * mistake fails, and a small transcript gives the Gesamtnote worked out by hand. None has an Orientierungsprüfung.
 */
import { describe, expect, it } from "vitest";
import ekwJson from "../../../data/catalogs/ma-empirische-kulturwissenschaft-po2024.json";
import pirJson from "../../../data/catalogs/ma-peace-research-and-international-relations-po2024.json";
import mppscJson from "../../../data/catalogs/ma-public-policy-and-social-change-po2022.json";
import { catalogModuleInText } from "../catalog/lookup";
import type { ModuleState } from "../plan/status";
import { calendar, profile } from "../testFixtures";
import { areaCheck } from "./areas";
import { ectsSummary, type OwnCourse } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import type { ProgrammeCatalog } from "./types";

const pir = pirJson as unknown as ProgrammeCatalog;
const mppsc = mppscJson as unknown as ProgrammeCatalog;
const ekw = ekwJson as unknown as ProgrammeCatalog;

const planned = (code: string): ModuleState => ({ code, status: "planned" });
const passed = (code: string, grade?: number): ModuleState => ({
  code,
  status: "passed",
  ...(grade !== undefined ? { grade } : {}),
});
const part = (ects: number): OwnCourse => ({
  id: "seminar",
  title: "Compact seminar",
  ects,
  passed: true,
  block: "partial",
});
const failing = (check: ReturnType<typeof planCheck>) =>
  check.blocks.filter((b) => b.state !== "ok").map((b) => b.block);

describe("M.A. Peace Research and International Relations, PO 2024", () => {
  // Basics 51; whole electives M5 and M6 (24), M15 (12) and one compact seminar of M14 (3); the final module 30.
  const states = ["PIR-M1", "PIR-M2", "PIR-M3", "PIR-M4", "PIR-M5", "PIR-M6", "PIR-M15", "PIR-M16"].map(planned);

  it("passes a complete plan: 39 CP from whole electives, M15 and parts of modules together", () => {
    const check = planCheck(pir, states, [part(3)], "standard");
    expect(failing(check)).toEqual([]);
    expect(check.sums).toEqual([
      { blocks: ["electives", "practice", "partial"], ects: 39, min: 39, max: 39, ok: true },
    ]);
    expect(check.ok).toBe(true);
  });

  it("fails a plan of four whole electives: 48 CP where the ordinance asks for 39", () => {
    const check = planCheck(pir, [...states, planned("PIR-M7")], [], "standard");
    expect(check.sums[0]).toMatchObject({ ects: 48, ok: false });
    expect(check.ok).toBe(false);
  });

  it("fails 39 CP without the two whole modules of M5 to M14 it needs (BT § 5 Abs. 1 S. 3)", () => {
    const onlyParts = states.filter((s) => s.code !== "PIR-M5" && s.code !== "PIR-M6");
    const check = planCheck(pir, onlyParts, [part(27)], "standard");
    expect(check.sums[0]).toMatchObject({ ects: 39, ok: true });
    expect(check.blocks.find((b) => b.block === "electives")).toMatchObject({ ects: 0, state: "under" });
    expect(check.ok).toBe(false);
  });

  it("weights the final module 40 % and the CP-weighted rest 60 %, ungraded M14 left out", () => {
    const transcript = [
      passed("PIR-M1", 1.7),
      passed("PIR-M2", 2.3),
      passed("PIR-M5", 1.0),
      passed("PIR-M14"),
      passed("PIR-M16", 2.0),
    ];
    // Rest: (15 · 1,7 + 12 · 2,3 + 12 · 1,0) / 39 = 65,1 / 39 = 1,6692…; 0,6 · 1,6692… + 0,4 · 2,0 = 1,8015…, cut to 1,80.
    expect(overallGrade(pir, transcript, "standard").grade).toBe(1.8);
    // Parts of modules carry no grade: the Gesamtnote averages graded modules (BT § 12).
    expect(overallGrade(pir, transcript, "standard", [{ ...part(3), grade: 4.0 }]).grade).toBe(1.8);
  });

  it("has no Orientierungsprüfung, and finds a module by the code the Degree Manual prints", () => {
    const summary = ectsSummary(
      { catalog: pir, calendar, profile: profile({ track: "standard" }), modules: [], courses: [] },
      "2027-03-01",
    );
    expect(summary.orientation).toBeNull();
    expect(catalogModuleInText(pir, "M13 Peace Education (WiSe 2026/27)")?.code).toBe("PIR-M13");
  });
});

describe("Master of Public Policy and Social Change, PO 2022", () => {
  const states = ["MPPSC-M1", "MPPSC-M2", "MPPSC-M3", "MPPSC-M4", "MPPSC-M5", "MPPSC-M6", "MPPSC-M7", "MPPSC-M8"].map(
    planned,
  );

  it("passes a complete plan of the eight compulsory modules", () => {
    expect(planCheck(mppsc, states, [], "standard").ok).toBe(true);
  });

  it("fails a plan that takes the specialisation module M7 as a Zusatzleistung", () => {
    const check = planCheck(
      mppsc,
      states.map((s) => (s.code === "MPPSC-M7" ? { ...s, additional: true } : s)),
      [],
      "standard",
    );
    expect(failing(check)).toEqual(["compulsory"]);
    expect(check.ok).toBe(false);
  });

  it("weights the final module 30 % and the CP-weighted rest 70 %", () => {
    const transcript = [passed("MPPSC-M1", 2.0), passed("MPPSC-M5", 1.3), passed("MPPSC-M8", 1.7)];
    // Rest: (12 · 2,0 + 18 · 1,3) / 30 = 47,4 / 30 = 1,58; 0,7 · 1,58 + 0,3 · 1,7 = 1,616, cut to 1,61.
    expect(overallGrade(mppsc, transcript, "standard").grade).toBe(1.61);
  });
});

describe("M.A. Empirische Kulturwissenschaft, PO 2024", () => {
  const states = [
    "EKW-M 1",
    "EKW-M 2",
    "EKW-M 3",
    "EKW-M 4",
    "EKW-MA-MuSa-01",
    "EKW-MA-MuSa-02",
    "EKW-MA-MuSa-03",
    "EKW-M 5",
  ].map(planned);

  it("passes a complete plan with the Profillinie Museum und Sammlungen", () => {
    expect(planCheck(ekw, states, [], "standard").ok).toBe(true);
    expect(areaCheck(ekw, states, "standard")?.used.map((t) => [t.area.id, t.ects])).toEqual([["museum", 30]]);
    expect(areaCheck(ekw, states, "standard")?.ok).toBe(true);
  });

  it("fails a Profillinie mixed from two: one line, all three of its modules", () => {
    const mixed = states.map((s) => (s.code === "EKW-MA-MuSa-03" ? planned("EKW-MA-Div-03") : s));
    const check = areaCheck(ekw, mixed, "standard");
    expect(check?.checks).toMatchObject({ areaCount: false, range: false });
    expect(check?.ok).toBe(false);
  });

  it("weights the final module 60 %, the Profillinie 40/3 % and the other modules 80/3 %", () => {
    const transcript = [
      passed("EKW-M 1", 2.0),
      passed("EKW-M 3", 1.3),
      passed("EKW-M 4"),
      passed("EKW-MA-MuSa-01", 1.7),
      passed("EKW-MA-MuSa-02", 2.3),
      passed("EKW-M 5", 1.0),
    ];
    // Core: (12 · 2,0 + 18 · 1,3) / 30 = 1,58. Profillinie: (9 · 1,7 + 12 · 2,3) / 21 = 42,9 / 21 = 2,0428…
    // 0,6 · 1,0 + 0,4 / 3 · 2,0428… + 0,8 / 3 · 1,58 = 0,6 + 0,2723… + 0,4213… = 1,2937…, cut to 1,29.
    expect(overallGrade(ekw, transcript, "standard").grade).toBe(1.29);
  });

  it("sets no last study semester and no Orientierungsprüfung", () => {
    const summary = ectsSummary(
      { catalog: ekw, calendar, profile: profile({ track: "standard" }), modules: [], courses: [] },
      "2027-03-01",
    );
    expect([summary.finalDeadline, summary.orientation]).toEqual([null, null]);
    expect(catalogModuleInText(ekw, "MA-MuSa-02 Ausstellungsprojekt")?.code).toBe("EKW-MA-MuSa-02");
  });
});
