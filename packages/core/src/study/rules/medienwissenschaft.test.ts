/**
 * B.A. Medienwissenschaft as Hauptfach and Nebenfach, PO 2026 under the KRPO 2021 and PO 2019 under its own general part of 2019,
 * with invented students: a complete plan passes, a typical mistake fails, the Fachnoten are worked out by hand from the Besondere
 * Teile, and the module deadlines (PO 2026) and the Orientierungsprüfung (PO 2019) count their modules. Composed with the Nebenfach
 * BWL, the KRPO degree weighs the Fachnoten 99 : 60 (KRPO § 35 Abs. 2), the PO 2019's five to three (AT 2019 § 29 Abs. 2).
 */
import { describe, expect, it } from "vitest";
import hf2019Json from "../../../data/catalogs/hf-medienwissenschaft-po2019.json";
import hf2026Json from "../../../data/catalogs/hf-medienwissenschaft-po2026.json";
import nf2019Json from "../../../data/catalogs/nf-medienwissenschaft-po2019.json";
import nf2026Json from "../../../data/catalogs/nf-medienwissenschaft-po2026.json";
import { catalogOf } from "../catalog/degree";
import { MEW_2019 } from "../catalog/frames/mew2019";
import { catalogModuleInText } from "../catalog/lookup";
import type { ModuleState } from "../plan/status";
import { examProcedureOf, studyRulesOf } from "../regulations/registry";
import { calendar, profile } from "../testFixtures";
import { catalogIssues } from "./check";
import { ectsSummary, type OwnCourse } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import type { ProgrammeCatalog } from "./types";

const hf2026 = hf2026Json as unknown as ProgrammeCatalog;
const nf2026 = nf2026Json as unknown as ProgrammeCatalog;
const hf2019 = hf2019Json as unknown as ProgrammeCatalog;
const nf2019 = nf2019Json as unknown as ProgrammeCatalog;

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
const keySkills: OwnCourse[] = [
  { id: "uek", title: "Kurs aus dem Studium Professionale", ects: 12, passed: true, block: "keySkills" },
];
const summary = (catalog: ProgrammeCatalog, modules: ModuleState[], track: string) =>
  ectsSummary({ catalog, calendar, profile: profile({ track }), modules, courses: [] }, "2027-03-01");
const codes = (prefix: string, ...names: string[]) => names.map((name) => `${prefix}${name}`);

const BASE = ["G1", "G2", "G3", "F1", "F2", "L1"];
const PROFIL_1 = ["S1 I", "S2 I"];
const PROFIL_2 = ["S1a II", "S1b II", "S2 II"];

/** An invented Hauptfach student of the PO 2026 in Profil I. */
const hf2026Transcript = [
  passed("MEW-G1", 2.0),
  passed("MEW-G2", 1.7),
  passed("MEW-G3", 2.3),
  passed("MEW-F1", 1.3),
  passed("MEW-F2", 2.7),
  passed("MEW-L1", 1.0),
  passed("MEW-S1 I", 2.0),
  passed("MEW-S2 I", 1.7),
  passed("MEW-P1"),
  passed("MEW-P2", 1.3),
];

describe("B.A. Medienwissenschaft Hauptfach, PO 2026", () => {
  it("passes a complete plan in either profile: 81 subject CP, P1, the 12 CP of ÜbK and the Bachelorarbeit", () => {
    for (const [track, profil] of [
      ["profil1", PROFIL_1],
      ["profil2", PROFIL_2],
    ] as const) {
      const check = planCheck(hf2026, codes("MEW-", ...BASE, ...profil, "P1", "P2").map(planned), keySkills, track);
      expect(failing(check)).toEqual([]);
      expect(check.ok).toBe(true);
    }
  });

  it("fails a plan without the courses of überfachliche Kompetenzen, or with P1 as a Zusatzleistung", () => {
    const plan = codes("MEW-", ...BASE, ...PROFIL_1, "P1", "P2").map(planned);
    expect(failing(planCheck(hf2026, plan, [], "profil1"))).toEqual([["keySkills", "under"]]);
    expect(failing(planCheck(hf2026, asAdditional(plan, "MEW-P1"), keySkills, "profil1"))).toEqual([
      ["praktikum", "under"],
    ]);
  });

  it("weights the Bachelorarbeit 20 % and the other graded modules 80 % by CP, without P1 and ÜbK (BT § 13)", () => {
    // 12 · 2,0 + 9 · 1,7 + 9 · 2,3 + 9 · 1,3 + 9 · 2,7 + 12 · 1,0 + 12 · 2,0 + 9 · 1,7 = 147,3; 147,3 / 81 = 1,8185…
    // 0,8 · 1,8185… + 0,2 · 1,3 = 1,4548… + 0,26 = 1,7148…, cut to 1,71.
    expect(overallGrade(hf2026, hf2026Transcript, "profil1").grade).toBe(1.71);
  });

  it("counts G1, G2 and F1 toward the module deadline of FS 4, allows 9 additional CP and follows the KRPO", () => {
    expect(summary(hf2026, [passed("MEW-G1", 2.0), passed("MEW-G2", 1.7)], "profil1")).toMatchObject({
      orientation: { ects: 21, required: 30, met: false },
      additionalMax: 9,
    });
    expect(
      summary(
        hf2026,
        codes("MEW-", "G1", "G2", "F1").map((code) => passed(code, 2.0)),
        "profil1",
      ).orientation,
    ).toMatchObject({ met: true });
    expect(examProcedureOf("hf-medienwissenschaft-po2026")?.id).toBe("krpo2021-uni");
    expect([hf2026.rules.profil1?.orientation?.kind, nf2026.rules.standard?.orientation?.kind]).toEqual([
      "moduleDeadline",
      "moduleDeadline",
    ]);
    expect(hf2019.rules.profil1?.orientation?.kind).toBeUndefined();
  });
});

describe("Nebenfach Medienwissenschaft, PO 2026", () => {
  it("passes the six compulsory modules and fails a plan that takes L1 as a Zusatzleistung, which BT § 3 Abs. 3 rules out", () => {
    const plan = codes("MEW-", ...BASE).map(planned);
    expect(planCheck(nf2026, plan, [], "standard").ok).toBe(true);
    expect(failing(planCheck(nf2026, asAdditional(plan, "MEW-L1"), [], "standard"))).toEqual([["pflicht", "under"]]);
  });

  it("takes the CP-weighted mean of all graded modules (BT § 9) and shares the Hauptfach's modules", () => {
    const transcript = [
      passed("MEW-G1", 2.3),
      passed("MEW-G2", 1.7),
      passed("MEW-G3", 2.0),
      passed("MEW-F1", 1.3),
      passed("MEW-F2", 2.7),
      passed("MEW-L1", 1.0),
    ];
    // 12 · 2,3 + 9 · 1,7 + 9 · 2,0 + 9 · 1,3 + 9 · 2,7 + 12 · 1,0 = 108,9; 108,9 / 60 = 1,815, cut to 1,81.
    expect(overallGrade(nf2026, transcript, "standard").grade).toBe(1.81);
    expect(nf2026.modules.map((m) => m.code).every((code) => hf2026.modules.some((m) => m.code === code))).toBe(true);
  });
});

describe("B.A. Medienwissenschaft Hauptfach and Nebenfach, PO 2019", () => {
  it("passes a complete Hauptfach plan in Profil II and a complete Nebenfach", () => {
    expect(
      failing(planCheck(hf2019, codes("MEWB-", ...BASE, ...PROFIL_2, "P1", "P2").map(planned), keySkills, "profil2")),
    ).toEqual([]);
    expect(planCheck(nf2019, codes("MEWB-", ...BASE).map(planned), [], "standard").ok).toBe(true);
  });

  it("fails a Profil I plan that takes the research project as a Zusatzleistung", () => {
    const plan = codes("MEWB-", ...BASE, ...PROFIL_1, "P1", "P2").map(planned);
    expect(failing(planCheck(hf2019, asAdditional(plan, "MEWB-S2 I"), keySkills, "profil1"))).toEqual([
      ["profil", "under"],
    ]);
  });

  it("has an Orientierungsprüfung of G1 and G2, lost after FS 4, and the AT 2019's exam rules until 30.09.2033", () => {
    expect(summary(hf2019, [passed("MEWB-G1", 2.0)], "profil1").orientation).toMatchObject({
      ects: 12,
      required: 21,
      met: false,
    });
    expect(
      summary(
        nf2019,
        codes("MEWB-", "G1", "G2").map((code) => passed(code, 2.0)),
        "standard",
      ).orientation,
    ).toMatchObject({ met: true });
    expect(examProcedureOf("nf-medienwissenschaft-po2019")).toMatchObject({
      id: "at-mew-ba-2019",
      withdrawal: { oralWorkingDays: 3 },
    });
    expect(studyRulesOf("hf-medienwissenschaft-po2019")?.po).toMatchObject({ from: "WS 2019/20", until: "2033-09-30" });
  });
});

/** An invented Nebenfach BWL: B110 and S100 graded so far, (6 · 2,0 + 6 · 1,3) / 12 = 1,65. */
const bwl = [passed("B110", 2.0), passed("S100", 1.3)];

describe("Degrees with Hauptfach Medienwissenschaft and Nebenfach BWL", () => {
  it("weighs the KRPO Fachnoten 99 : 60 and cuts to one decimal (KRPO § 35 Abs. 2)", () => {
    const degree = catalogOf({
      programme: "hf-medienwissenschaft-po2026",
      parts: ["hf-medienwissenschaft-po2026", "nf-bwl-po2023"],
    });
    expect(degree.id).toBe("krpo2021:hf-medienwissenschaft-po2026+nf-bwl-po2023");
    expect(catalogIssues(degree)).toEqual([]);
    const grade = overallGrade(degree, [...hf2026Transcript, ...bwl], "profil1");
    // (99 · 1,71 + 60 · 1,65) / 159 = 268,29 / 159 = 1,6873…, cut to 1,6.
    expect(grade.parts?.map((p) => p.mean)).toEqual([1.71, 1.65]);
    expect(grade.grade).toBe(1.6);
  });

  it("weighs the PO 2019's Fachnoten five to three with a KRPO Nebenfach and cuts to two decimals (AT 2019 § 29 Abs. 2)", () => {
    const degree = catalogOf({
      programme: "hf-medienwissenschaft-po2019",
      parts: ["hf-medienwissenschaft-po2019", "nf-bwl-po2023"],
    });
    expect(degree.id).toBe("mew2019:hf-medienwissenschaft-po2019+nf-bwl-po2023");
    // AT 2019 § 3 Abs. 2 S. 1: any subject studied with 60 CP, so a Nebenfach of any frame.
    expect(MEW_2019.slots.roles.find((slot) => slot.role === "minor")?.accepts).toBe("any");
    expect(catalogIssues(degree)).toEqual([]);
    const transcript = [
      passed("MEWB-G1", 1.7),
      passed("MEWB-G2", 2.0),
      passed("MEWB-G3", 2.3),
      passed("MEWB-F1", 1.3),
      passed("MEWB-F2", 2.7),
      passed("MEWB-L1", 1.0),
      passed("MEWB-S1a II", 3.0),
      passed("MEWB-S1b II", 2.3),
      passed("MEWB-S2 II", 1.7),
      passed("MEWB-P1"),
      passed("MEWB-P2", 2.0),
    ];
    // 12 · 1,7 + 9 · 2,0 + 6 · 2,3 + 9 · 1,3 + 9 · 2,7 + 15 · 1,0 + 6 · 3,0 + 6 · 2,3 + 9 · 1,7 = 150,3; 150,3 / 81 = 1,8555…
    // Fachnote 0,8 · 1,8555… + 0,2 · 2,0 = 1,8844…, cut to 1,88. (5 · 1,88 + 3 · 1,65) / 8 = 14,35 / 8 = 1,79375, cut to 1,79.
    const grade = overallGrade(degree, [...transcript, ...bwl], "profil2");
    expect(grade.parts?.map((p) => p.mean)).toEqual([1.88, 1.65]);
    expect(grade.grade).toBe(1.79);
  });

  it("cuts the PO 2019's Fachnote to two decimals before weighting it, the reading its gradeTruncation gap names", () => {
    const degree = catalogOf({
      programme: "hf-medienwissenschaft-po2019",
      parts: ["hf-medienwissenschaft-po2019", "nf-bwl-po2023"],
    });
    // HF (12 · 1,3 + 9 · 2,3) / 21 = 1,7285…, cut to 1,72; NF 2,0. (5 · 1,72 + 3 · 2,0) / 8 = 1,825, cut to 1,82.
    // Uncut, (5 · 1,7285… + 3 · 2,0) / 8 = 1,8303… would give 1,83: the last decimal the gap says the reading can move.
    const grade = overallGrade(
      degree,
      [passed("MEWB-G1", 1.3), passed("MEWB-G2", 2.3), passed("B110", 2.0)],
      "profil2",
    );
    expect(grade.parts?.map((p) => p.mean)).toEqual([1.72, 2.0]);
    expect(grade.grade).toBe(1.82);
  });

  it("finds the student's module from an ILIAS title that prints the handbook's code, MEW- for the PO 2026 and MEWB- for the PO 2019", () => {
    const krpo = catalogOf({
      programme: "hf-medienwissenschaft-po2026",
      parts: ["hf-medienwissenschaft-po2026", "nf-bwl-po2023"],
    });
    expect(catalogModuleInText(krpo, "G2 Medientheorie (Vorlesung) WS 2026/27")?.code).toBe("MEW-G2");
    expect(catalogModuleInText(krpo, "S1a II: Seminar Journalismusforschung")?.code).toBe("MEW-S1a II");
    expect(catalogModuleInText(krpo, "S2 II Forschungsprojekt")?.code).toBe("MEW-S2 II");
    const old = catalogOf({
      programme: "hf-medienwissenschaft-po2019",
      parts: ["hf-medienwissenschaft-po2019", "nf-bwl-po2023"],
    });
    expect(catalogModuleInText(old, "G2 Einführung in die Methoden der Medienforschung")?.code).toBe("MEWB-G2");
    expect(catalogModuleInText(old, "Lehrredaktion Radio (L1)")?.code).toBe("MEWB-L1");
    expect(catalogModuleInText(old, "S1 I Medienkultur und Ästhetik")?.code).toBe("MEWB-S1 I");
    expect(catalogModuleInText(nf2019, "F1 Medientheorie, Übung")?.code).toBe("MEWB-F1");
    expect(catalogModuleInText(nf2019, "P2 Kolloquium")).toBeNull();
  });
});
