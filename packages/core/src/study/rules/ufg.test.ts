/**
 * B.A. Ur- und Frühgeschichtliche Archäologie und Archäologie des Mittelalters as Hauptfach and Nebenfach (BT 2012 as amended from
 * WS 2021/22, under its own AT 2012), with invented students: a complete plan passes, a typical mistake fails, the Fachnoten are
 * worked out by hand from BT § 12, and there is no Orientierungsprüfung. Composed with the Nebenfach BWL, the degree weighs the
 * Fachnoten five to three (AT § 29 Abs. 2); the Nebenfach UFG composes with a KRPO Hauptfach too.
 */
import { describe, expect, it } from "vitest";
import hfJson from "../../../data/catalogs/hf-ufg-po2021.json";
import nfJson from "../../../data/catalogs/nf-ufg-po2021.json";
import { catalogOf, partOptions } from "../catalog/degree";
import { KRPO_2021 } from "../catalog/frames/krpo2021";
import { UFG_2012 } from "../catalog/frames/ufg2012";
import { catalogModuleInText } from "../catalog/lookup";
import type { ModuleState } from "../plan/status";
import { examProcedureOf, studyRulesOf } from "../regulations/registry";
import { catalogIssues } from "./check";
import type { OwnCourse } from "./ects";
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
const asAdditional = (states: readonly ModuleState[], code: string) =>
  states.map((s) => (s.code === code ? { ...s, additional: true } : s));
const failing = (check: ReturnType<typeof planCheck>) =>
  check.blocks.filter((b) => b.state !== "ok").map((b) => [b.block, b.state]);
const codes = (...numbers: number[]) => numbers.map((n) => `UFGAM_BA_${n}`);
const keySkills: OwnCourse[] = [
  { id: "sq", title: "Sprachkurs Französisch", ects: 21, passed: true, block: "keySkills" },
];
const minorOf = (frame: typeof UFG_2012) => {
  const slot = frame.slots.roles.find((s) => s.role === "minor");
  if (!slot) throw new Error(`${frame.id} has a minor slot`);
  return slot;
};

/** An invented Hauptfach student with every module graded. */
const hfTranscript = [
  passed("UFGAM_BA_1", 1.7),
  passed("UFGAM_BA_2", 2.3),
  passed("UFGAM_BA_3", 1.3),
  passed("UFGAM_BA_4", 2.0),
  passed("UFGAM_BA_5", 2.7),
  passed("UFGAM_BA_6", 1.0),
  passed("UFGAM_BA_7", 1.3),
  passed("UFGAM_BA_8", 2.0),
  passed("UFGAM_BA_9", 1.7),
  passed("UFGAM_BA_10", 1.0),
  passed("UFGAM_BA_11", 1.3),
];

describe("B.A. Ur- und Frühgeschichtliche Archäologie Hauptfach, PO 2021", () => {
  it("passes a complete plan: UFGAM_BA_1 to 11 and the 21 CP of überfachliche Kompetenzen", () => {
    const check = planCheck(hf, codes(1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11).map(planned), keySkills, "standard");
    expect(failing(check)).toEqual([]);
    expect(check.ok).toBe(true);
  });

  it("fails a plan without the courses of überfachliche Kompetenzen, or with the excavation module as a Zusatzleistung", () => {
    const plan = codes(1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11).map(planned);
    expect(failing(planCheck(hf, plan, [], "standard"))).toEqual([["keySkills", "under"]]);
    expect(failing(planCheck(hf, asAdditional(plan, "UFGAM_BA_7"), keySkills, "standard"))).toEqual([
      ["pflicht", "under"],
    ]);
  });

  it("weights the Bachelormodul 20 % and the other graded modules 80 % by LP (BT § 12 Abs. 1)", () => {
    // 9 · 1,7 + 12 · 2,3 + 9 · 1,3 + 9 · 2,0 + 9 · 2,7 + 9 · 1,0 + 9 · 1,3 + 6 · 2,0 + 9 · 1,7 + 6 · 1,0 = 150,9; 150,9 / 87 = 1,7344…
    // 0,8 · 1,7344… + 0,2 · 1,3 = 1,3875… + 0,26 = 1,6475…, cut to 1,64.
    expect(overallGrade(hf, hfTranscript, "standard").grade).toBe(1.64);
  });

  it("has no Orientierungsprüfung and follows its own AT 2012's exam rules", () => {
    expect(hf.rules.standard?.orientation).toBeUndefined();
    expect(nf.rules.standard?.orientation).toBeUndefined();
    expect(examProcedureOf("hf-ufg-po2021")).toMatchObject({
      id: "ufg-ba2012",
      retake: { maxAttempts: 3, fromPrevious: true },
    });
    expect(studyRulesOf("nf-ufg-po2021")?.po).toMatchObject({ from: "WS 2021/22", until: null });
  });
});

describe("Nebenfach Ur- und Frühgeschichtliche Archäologie, PO 2021", () => {
  it("passes the seven compulsory modules and fails a plan that takes UFGAM_BA_8 as a Zusatzleistung", () => {
    const plan = codes(1, 3, 4, 5, 6, 7, 8).map(planned);
    expect(planCheck(nf, plan, [], "standard").ok).toBe(true);
    expect(failing(planCheck(nf, asAdditional(plan, "UFGAM_BA_8"), [], "standard"))).toEqual([["pflicht", "under"]]);
  });

  it("takes the LP-weighted mean of the graded exams (BT § 12 Abs. 2) and shares every module with the Hauptfach", () => {
    const transcript = [
      passed("UFGAM_BA_1", 2.0),
      passed("UFGAM_BA_3", 1.7),
      passed("UFGAM_BA_4", 2.3),
      passed("UFGAM_BA_5", 1.3),
      passed("UFGAM_BA_6", 3.0),
      passed("UFGAM_BA_7", 1.0),
      passed("UFGAM_BA_8", 2.7),
    ];
    // 9 · 2,0 + 9 · 1,7 + 9 · 2,3 + 9 · 1,3 + 9 · 3,0 + 9 · 1,0 + 6 · 2,7 = 117,9; 117,9 / 60 = 1,965, cut to 1,96.
    expect(overallGrade(nf, transcript, "standard").grade).toBe(1.96);
    expect(nf.modules.every((m) => hf.modules.some((h) => h.code === m.code && h.ects === m.ects))).toBe(true);
  });
});

describe("Degrees with Ur- und Frühgeschichtliche Archäologie", () => {
  it("offers any other Nebenfach with the Hauptfach, and the Nebenfach to a KRPO Hauptfach", () => {
    const offered = partOptions(UFG_2012, minorOf(UFG_2012), ["hf-ufg-po2021"]).map((p) => p.id);
    expect(offered).toEqual(expect.arrayContaining(["nf-bwl-po2023", "nf-vwl-po2023"]));
    expect(offered).not.toContain("nf-ufg-po2021");
    expect(partOptions(KRPO_2021, minorOf(KRPO_2021), []).map((p) => p.id)).toContain("nf-ufg-po2021");
  });

  it("weighs the Fachnoten five to three with the Nebenfach BWL and cuts to two decimals (AT § 29 Abs. 2, § 22 Abs. 3)", () => {
    const degree = catalogOf({ programme: "hf-ufg-po2021", parts: ["hf-ufg-po2021", "nf-bwl-po2023"] });
    expect(degree.id).toBe("ufg2012:hf-ufg-po2021+nf-bwl-po2023");
    expect(catalogIssues(degree)).toEqual([]);
    // An invented Nebenfach BWL: (6 · 2,3 + 6 · 1,7) / 12 = 2,0. (5 · 1,64 + 3 · 2,0) / 8 = 14,2 / 8 = 1,775, cut to 1,77.
    const grade = overallGrade(degree, [...hfTranscript, passed("B110", 2.3), passed("S100", 1.7)], "standard");
    expect(grade.parts?.map((p) => p.mean)).toEqual([1.64, 2]);
    expect(grade.grade).toBe(1.77);
  });

  it("finds the student's module from an ILIAS title that prints its code, in the part and in the composed degree", () => {
    const degree = catalogOf({ programme: "hf-ufg-po2021", parts: ["hf-ufg-po2021", "nf-bwl-po2023"] });
    expect(catalogModuleInText(degree, "UFGAM_BA_10 Kolloquium zur Bachelorarbeit WS 2026/27")?.code).toBe(
      "UFGAM_BA_10",
    );
    expect(catalogModuleInText(degree, "Vorlesung Neolithikum (UFGAM_BA_4)")?.code).toBe("UFGAM_BA_4");
    expect(catalogModuleInText(degree, "UFGAM_BA_1 Einführung, Tutorium")?.code).toBe("UFGAM_BA_1");
    expect(catalogModuleInText(nf, "UFGAM_BA_7 Übung Fundbearbeitung")?.code).toBe("UFGAM_BA_7");
    expect(catalogModuleInText(nf, "UFGAM_BA_10 Kolloquium")).toBeNull();
  });
});
