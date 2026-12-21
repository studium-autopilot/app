/**
 * Geschichtswissenschaft as Hauptfach and Nebenfach of the B.A. under the PO 2012 (as amended 2018) and the Fachbereich's general
 * part of 2012, which its students may finish under until 31.03.2029, with invented students: a complete plan passes, a typical
 * mistake fails, the Orientierungsprüfung, and a small transcript gives the Fachnote worked out by hand from BT § 12; then a
 * degree under the frame of that general part, Hauptfach five and Nebenfach three times.
 */
import { describe, expect, it } from "vitest";
import hfJson from "../../../data/catalogs/hf-geschichtswissenschaft-po2012.json";
import nfJson from "../../../data/catalogs/nf-geschichtswissenschaft-po2012.json";
import { catalogOf } from "../catalog/degree";
import type { ModuleState } from "../plan/status";
import { studyRulesOf } from "../regulations/registry";
import { calendar, profile } from "../testFixtures";
import { ectsSummary, type OwnCourse } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import type { ProgrammeCatalog } from "./types";

const hf = hfJson as unknown as ProgrammeCatalog;
const nf = nfJson as unknown as ProgrammeCatalog;

const planned = (code: string): ModuleState => ({ code, status: "planned" });
const passed = (code: string, grade?: number): ModuleState => ({
  code,
  status: "passed",
  ...(grade !== undefined ? { grade } : {}),
});
const keySkills: OwnCourse = { id: "uek", title: "Studium Professionale", ects: 21, passed: true, block: "keySkills" };
const wahlbereich: OwnCourse = { id: "wb", title: "Übung", ects: 15, passed: true, block: "electives" };
const failing = (check: ReturnType<typeof planCheck>) =>
  check.blocks.filter((b) => b.state !== "ok").map((b) => [b.block, b.state]);
const grund = ["Gesch_BA_GM_1", "Gesch_BA_GM_2", "Gesch_BA_GM_3", "Gesch_BA_GM_4"];

describe("B.A. Geschichtswissenschaft, Hauptfach, PO 2012", () => {
  it("passes the four Grundmodule, the Wahlbereich, two Aufbaumodule, the thesis and 21 CP überfachliche Kompetenzen: 120 CP", () => {
    const states = [...grund, "Gesch_BA_AM_1", "Gesch_BA_AM_2", "Gesch_BA_PM"].map(planned);
    expect(failing(planCheck(hf, states, [wahlbereich, keySkills], "standard"))).toEqual([]);
  });

  it("fails with all three Aufbaumodule", () => {
    const states = [...grund, "Gesch_BA_AM_1", "Gesch_BA_AM_2", "Gesch_BA_AM_3", "Gesch_BA_PM"].map(planned);
    expect(failing(planCheck(hf, states, [wahlbereich, keySkills], "standard"))).toEqual([["advanced", "over"]]);
  });

  it("has an Orientierungsprüfung of GM_1 and one of GM_2 to GM_4 (18 CP), shown by the 3rd semester, under the general part's own procedure", () => {
    const data = (modules: ModuleState[]) => ({
      catalog: hf,
      calendar,
      profile: profile({ track: "standard" }),
      modules,
      courses: [],
    });
    expect(hf.rules.standard?.orientation?.kind ?? "orientationExam").toBe("orientationExam");
    expect(ectsSummary(data([passed("Gesch_BA_GM_1", 2.0)]), "2027-03-01").orientation).toMatchObject({
      ects: 6,
      met: false,
    });
    expect(
      ectsSummary(data([passed("Gesch_BA_GM_1", 2.0), passed("Gesch_BA_GM_4", 1.7)]), "2027-03-01").orientation,
    ).toMatchObject({ ects: 18, met: true });
    // Two of GM_2 to GM_4 are 24 CP, but without GM_1 (BT § 8 Abs. 1) the Orientierungsprüfung isn't passed.
    expect(
      ectsSummary(data([passed("Gesch_BA_GM_2", 2.0), passed("Gesch_BA_GM_3", 1.7)]), "2027-03-01").orientation,
    ).toMatchObject({ ects: 12, met: false });
    expect(studyRulesOf("hf-geschichtswissenschaft-po2012")).toMatchObject({
      procedure: "geschichte-ba2012",
      po: { until: "2029-03-31" },
      additional: null,
    });
    expect(hf.part).toMatchObject({ frame: "geschichte2012", role: "major", subject: "geschichte" });
  });

  it("weights the Zwischenprüfung 40 %, each Aufbaumodul 20 % and the thesis 20 %, cut to two decimals", () => {
    const transcript = [
      passed("Gesch_BA_GM_1", 1.0),
      passed("Gesch_BA_GM_2", 2.0),
      passed("Gesch_BA_GM_3", 2.3),
      passed("Gesch_BA_GM_4", 1.7),
      passed("Gesch_BA_AM_1", 1.3),
      passed("Gesch_BA_AM_3", 2.0),
      passed("Gesch_BA_PM", 1.3),
    ];
    // Zwischenprüfung (6 · 1,0 + 12 · 2,0 + 12 · 2,3 + 12 · 1,7) / 42 = 78 / 42 = 1,857…; 0,4 · 1,857… + 0,4 · 1,65 + 0,2 · 1,3
    // = 0,742… + 0,66 + 0,26 = 1,662…, cut to 1,66.
    expect(overallGrade(hf, transcript, "standard", [keySkills]).grade).toBe(1.66);
  });

  it("tells on GM_2 to GM_4 that one of them ends in an oral Vorlesungsprüfung (BT § 3 Abs. 2 and 3), in the Nebenfach too", () => {
    for (const catalog of [hf, nf]) {
      for (const code of ["Gesch_BA_GM_2", "Gesch_BA_GM_3", "Gesch_BA_GM_4"]) {
        expect(catalog.modules.find((m) => m.code === code)?.assessment).toMatch(
          /mindestens einem von GM_2 bis GM_4 stattdessen eine mündliche Vorlesungsprüfung/,
        );
      }
    }
  });
});

describe("B.A. Geschichtswissenschaft, Nebenfach, PO 2012", () => {
  it("passes the four Grundmodule and two of the three Teil-Aufbaumodule, and fails with one", () => {
    expect(planCheck(nf, [...grund, "Gesch_BA_AM_1N", "Gesch_BA_AM_2N"].map(planned), [], "standard").ok).toBe(true);
    expect(failing(planCheck(nf, [...grund, "Gesch_BA_AM_3N"].map(planned), [], "standard"))).toEqual([
      ["advanced", "under"],
    ]);
  });

  it("weights the Zwischenprüfung 70 % and each Teil-Aufbaumodul 15 %, cut to two decimals", () => {
    const transcript = [
      passed("Gesch_BA_GM_1", 1.0),
      passed("Gesch_BA_GM_2", 2.0),
      passed("Gesch_BA_GM_3", 1.7),
      passed("Gesch_BA_GM_4", 2.3),
      passed("Gesch_BA_AM_1N", 1.3),
      passed("Gesch_BA_AM_2N", 2.0),
    ];
    // Zwischenprüfung 78 / 42 = 1,857…; 0,7 · 1,857… + 0,15 · 1,3 + 0,15 · 2,0 = 1,3 + 0,195 + 0,3 = 1,795 → 1,79.
    expect(overallGrade(nf, transcript, "standard").grade).toBe(1.79);
  });
});

describe("a degree under the Fachbereich's general part of 2012", () => {
  it("Hauptfach Geschichtswissenschaft with Nebenfach BWL: Hauptfach five, Nebenfach three times, cut to two decimals", () => {
    const degree = catalogOf({
      programme: "hf-geschichtswissenschaft-po2012",
      parts: ["hf-geschichtswissenschaft-po2012", "nf-bwl-po2023"],
    });
    expect(degree.id).toBe("geschichte2012:hf-geschichtswissenschaft-po2012+nf-bwl-po2023");
    const states = [
      passed("Gesch_BA_GM_1", 1.0),
      passed("Gesch_BA_GM_2", 2.0),
      passed("Gesch_BA_GM_3", 2.3),
      passed("Gesch_BA_GM_4", 1.7),
      passed("Gesch_BA_AM_1", 1.3),
      passed("Gesch_BA_AM_3", 2.0),
      passed("Gesch_BA_PM", 1.0),
      passed("B110", 2.0),
      passed("S100", 1.0),
    ];
    const grade = overallGrade(degree, states, degree.undecidedTrack);
    // Hauptfach 0,742… + 0,66 + 0,2 = 1,602… → 1,60; Nebenfach (6 · 2,0 + 6 · 1,0) / 12 = 1,5;
    // (5 · 1,6 + 3 · 1,5) / 8 = 12,5 / 8 = 1,5625 → 1,56.
    expect(grade.parts?.map((p) => [p.part, p.mean])).toEqual([
      [0, 1.6],
      [1, 1.5],
    ]);
    expect(grade.grade).toBe(1.56);
  });
});
