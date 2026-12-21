/**
 * The catalogs of the partial programmes (Nebenfach VWL and BWL, the subject Wirtschaftswissenschaft in the B.Ed. and the M.Ed.)
 * with invented students: a complete plan passes, a typical mistake fails, and a small transcript gives the grade worked out by
 * hand.
 */
import { describe, expect, it } from "vitest";
import vwlJson from "../../../data/catalogs/nf-vwl-po2023.json";
import bwlJson from "../../../data/catalogs/nf-bwl-po2023.json";
import bedJson from "../../../data/catalogs/bed-wiwi-po2015.json";
import medJson from "../../../data/catalogs/med-wirtschaftswissenschaft-po2018.json";
import type { ModuleState } from "../plan/status";
import { calendar, profile } from "../testFixtures";
import { areaCheck } from "./areas";
import { ectsSummary } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import { inPlan } from "./track";
import type { ProgrammeCatalog } from "./types";

const vwl = vwlJson as unknown as ProgrammeCatalog;
const bwl = bwlJson as unknown as ProgrammeCatalog;
const bed = bedJson as unknown as ProgrammeCatalog;
const med = medJson as unknown as ProgrammeCatalog;

const planned = (...codes: string[]): ModuleState[] => codes.map((code) => ({ code, status: "planned" }));
const inElectives = (code: string): ModuleState => ({ code, status: "planned", countsIn: "electives" });
const passed = (code: string, grade?: number): ModuleState => ({
  code,
  status: "passed",
  ...(grade !== undefined ? { grade } : {}),
});
const failing = (check: ReturnType<typeof planCheck>) =>
  check.blocks.filter((b) => b.state !== "ok").map((b) => b.block);
const moduleOf = (catalog: ProgrammeCatalog, code: string) => {
  const found = catalog.modules.find((m) => m.code === code);
  if (!found) throw new Error(code);
  return found;
};

describe("Nebenfach Volkswirtschaftslehre", () => {
  const compulsory = ["E101", "S100", "E170", "E130"];

  it("passes the handbook's example plan", () => {
    const states = planned(...compulsory, "S110", "E363", "E210", "E230", "E313", "E320");
    const check = planCheck(vwl, states, [], "standard");
    expect(failing(check)).toEqual([]);
    expect(check.blocks.find((b) => b.block === "electives")).toMatchObject({ ects: 30, min: 30, max: 30 });
    expect(check.ok).toBe(true);
    expect(areaCheck(vwl, states, "standard")).toBeNull();
  });

  it("takes a second statistics module as a Wahlbereich module once the student puts it there", () => {
    const first = planned(...compulsory, "S110", "E210", "E230", "E313", "E320");
    const moved = planCheck(vwl, [...first, inElectives("S111")], [], "standard");
    expect(moved.blocks.find((b) => b.block === "statistics")).toMatchObject({
      ects: 6,
      count: { planned: 1, required: 1 },
    });
    expect(moved.ok).toBe(true);
    const left = planCheck(vwl, [...first, ...planned("S111")], [], "standard");
    expect(left.blocks.find((b) => b.block === "statistics")).toMatchObject({ ects: 12, state: "over" });
    expect(failing(left)).toEqual(["statistics", "electives"]);
  });

  it("fails without a statistics module, and with a module outside the Wahlbereich list", () => {
    const noStatistics = planCheck(
      vwl,
      planned(...compulsory, "E363", "E210", "E230", "E313", "E320", "E324"),
      [],
      "standard",
    );
    expect(failing(noStatistics)).toEqual(["statistics", "electives"]);
    // E311 is a Schwerpunkt module of the Bachelor, not in the Nebenfach's Wahlbereich: it counts nowhere.
    const outside = planCheck(
      vwl,
      planned(...compulsory, "S110", "E363", "E210", "E230", "E313", "E311"),
      [],
      "standard",
    );
    expect(outside.blocks.find((b) => b.block === "electives")).toMatchObject({ ects: 24, state: "under" });
    expect(outside.ok).toBe(false);
  });

  it("checks the Orientierungsprüfung and cuts the Fachgesamtnote after two decimals", () => {
    const states = [passed("E101", 1.7), passed("S100", 2.3), passed("E330", 1.0)];
    const ects = ectsSummary(
      { catalog: vwl, calendar, profile: profile({ track: "standard" }), modules: states, courses: [] },
      "2027-03-01",
    );
    expect(ects.orientation).toMatchObject({ ects: 12, required: 18, met: false });
    // (6 · 1,7 + 6 · 2,3 + 9 · 1,0) / 21 = 33 / 21 = 1,5714…, cut to 1,57.
    expect(overallGrade(vwl, states, "standard").grade).toBe(1.57);
  });
});

describe("Nebenfach Betriebswirtschaftslehre", () => {
  it("passes the handbook's example plan, which takes B200 and B240 in the Wahlbereich", () => {
    const states = [
      ...planned("B110", "S100", "B130", "E101", "S110", "B220", "B350", "B321"),
      inElectives("B200"),
      inElectives("B240"),
    ];
    const check = planCheck(bwl, states, [], "standard");
    expect(failing(check)).toEqual([]);
    expect(check.blocks.find((b) => b.block === "electives")).toMatchObject({ ects: 24, min: 24, max: 24 });
    expect(check.ok).toBe(true);
    expect(areaCheck(bwl, states, "standard")).toBeNull();
  });

  it("fails without a module of the Grundlagenmodul Kommunikation und Information", () => {
    const check = planCheck(
      bwl,
      [...planned("B110", "S100", "E101", "B130", "S110", "B350", "B321", "B180"), inElectives("B200")],
      [],
      "standard",
    );
    expect(failing(check)).toEqual(["communication"]);
    expect(check.ok).toBe(false);
  });

  it("averages the graded modules by CP", () => {
    const states = [passed("B110", 2.0), passed("B320", 1.7), passed("S110", 3.0)];
    // (6 · 2,0 + 9 · 1,7 + 6 · 3,0) / 21 = 45,3 / 21 = 2,1571…, cut to 2,15.
    expect(overallGrade(bwl, states, "standard").grade).toBe(2.15);
  });
});

describe("B.Ed. Wirtschaftswissenschaft", () => {
  const subject = ["L100", "L101", "L102", "L200", "E101", "W300", "E130", "L300", "L203", "B220", "P200"];

  it("passes a complete plan with and without the Bachelorarbeit", () => {
    const without = planCheck(bed, planned(...subject), [], "withoutThesis");
    expect(without.ok).toBe(true);
    expect(without.blocks.reduce((total, b) => total + b.ects, 0)).toBe(81);
    const withThesis = planCheck(bed, planned(...subject, "L302"), [], "withThesis");
    expect(withThesis.ok).toBe(true);
    expect(withThesis.blocks.reduce((total, b) => total + b.ects, 0)).toBe(87);
    expect(areaCheck(bed, planned(...subject), "withThesis")).toBeNull();
  });

  it("allows one BWL Wahlpflichtmodul only, and plans the thesis only in its track", () => {
    expect(failing(planCheck(bed, planned(...subject, "B240"), [], "withoutThesis"))).toEqual(["businessElective"]);
    expect(inPlan(bed, moduleOf(bed, "L302"), undefined, "open")).toBe(false);
    expect(inPlan(bed, moduleOf(bed, "L302"), undefined, "withThesis")).toBe(true);
  });

  it("gives the subject grade with one decimal, without the thesis", () => {
    const states = [passed("L100", 2.0), passed("E101", 1.3), passed("B220", 1.7), passed("L302", 1.0)];
    // (9 · 2,0 + 6 · 1,3 + 6 · 1,7) / 21 = 36 / 21 = 1,714…, cut to 1,7; L302 counts only in the B.Ed. grade.
    expect(overallGrade(bed, states, "withThesis").grade).toBe(1.7);
  });
});

describe("M.Ed. Wirtschaftswissenschaft", () => {
  const subject = ["L500", "L401", "L402", "L501"];

  it("passes a complete plan with 28 CP, or 43 with the Masterarbeit", () => {
    expect(planCheck(med, planned(...subject), [], "withoutThesis").ok).toBe(true);
    const withThesis = planCheck(med, planned(...subject, "L502"), [], "withThesis");
    expect(withThesis.ok).toBe(true);
    expect(withThesis.blocks.map((b) => [b.block, b.ects])).toEqual([
      ["compulsory", 28],
      ["thesis", 15],
    ]);
    expect(areaCheck(med, planned(...subject), "withoutThesis")).toBeNull();
  });

  it("fails when L401 is kept as a Zusatzleistung instead of counting in the subject", () => {
    const states = [
      ...planned("L500", "L402", "L501"),
      { code: "L401", status: "passed", grade: 2.0, additional: true } satisfies ModuleState,
    ];
    const check = planCheck(med, states, [], "withThesis");
    expect(failing(check)).toEqual(["compulsory"]);
    expect(check.blocks[0]).toMatchObject({ ects: 22, min: 28 });
  });

  it("gives the subject grade with one decimal, without the Masterarbeit", () => {
    const states = [
      passed("L500", 1.3),
      passed("L401", 2.7),
      passed("L402", 3.3),
      passed("L501", 2.0),
      passed("L502", 1.0),
    ];
    // (6 · 1,3 + 6 · 2,7 + 6 · 3,3 + 10 · 2,0) / 28 = 63,8 / 28 = 2,278…, cut to 2,2; BT § 8 leaves L502 out.
    expect(overallGrade(med, states, "withThesis").grade).toBe(2.2);
  });
});
