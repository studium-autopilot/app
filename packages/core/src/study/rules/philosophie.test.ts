/**
 * Philosophie/Ethik as a Lehramt subject (B.Ed. 2015 and 2026, M.Ed. 2018 and 2026) and Philosophie as Hauptfach and Nebenfach of
 * the B.A. (2021 and 2026), each part on its own with invented students: a complete plan passes, a typical mistake fails, the
 * PHIL-BA 01 deadline of the PO 2026, and a small transcript gives the Fachnote worked out by hand from the Besonderer Teil; then
 * a B.A., a B.Ed. and an M.Ed. degree with a Gesamtnote across their parts.
 */
import { describe, expect, it } from "vitest";
import bed15Json from "../../../data/catalogs/bed-philosophie-ethik-po2015.json";
import bed26Json from "../../../data/catalogs/bed-philosophie-ethik-po2026.json";
import hf21Json from "../../../data/catalogs/hf-philosophie-po2021.json";
import hf26Json from "../../../data/catalogs/hf-philosophie-po2026.json";
import med18Json from "../../../data/catalogs/med-philosophie-ethik-po2018.json";
import med26Json from "../../../data/catalogs/med-philosophie-ethik-po2026.json";
import nf26Json from "../../../data/catalogs/nf-philosophie-po2026.json";
import { catalogOf } from "../catalog/degree";
import { catalogModuleInText, moduleShortCode } from "../catalog/lookup";
import type { ModuleState } from "../plan/status";
import { atMed } from "../regulations/lehramtSources";
import { studyRulesOf } from "../regulations/registry";
import { calendar, profile } from "../testFixtures";
import { ectsSummary, type OwnCourse } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import type { ProgrammeCatalog } from "./types";

const cat = (json: unknown) => json as ProgrammeCatalog;
const bed15 = cat(bed15Json);
const bed26 = cat(bed26Json);
const med18 = cat(med18Json);
const med26 = cat(med26Json);
const hf21 = cat(hf21Json);
const hf26 = cat(hf26Json);
const nf26 = cat(nf26Json);

const planned = (code: string): ModuleState => ({ code, status: "planned" });
const passed = (code: string, grade?: number): ModuleState => ({
  code,
  status: "passed",
  ...(grade !== undefined ? { grade } : {}),
});
const keySkills: OwnCourse = { id: "uek", title: "Studium Professionale", ects: 21, passed: true, block: "keySkills" };
const failing = (check: ReturnType<typeof planCheck>) =>
  check.blocks.filter((b) => b.state !== "ok").map((b) => [b.block, b.state]);

describe("B.Ed. Philosophie/Ethik, PO 2026 and PO 2015", () => {
  const all = [
    "PHIL-BE 01",
    "PHIL-BE 02",
    "PHIL-BE 03",
    "PHIL-BE 04",
    "PHIL-BE 05",
    "PHIL-BE 06",
    "PHIL-BE 07",
    "PHIL-BE 08",
  ];
  const transcript = [
    passed("PHIL-BE 01", 2.0),
    passed("PHIL-BE 02", 1.7),
    passed("PHIL-BE 03", 2.3),
    passed("PHIL-BE 04", 1.0),
    passed("PHIL-BE 05", 1.3),
    passed("PHIL-BE 06", 2.7),
    passed("PHIL-BE 07", 1.7),
    passed("PHIL-BE 08", 2.0),
    passed("PHIL-BE 09", 5.0),
  ];

  for (const [name, bed] of [
    ["PO 2026", bed26],
    ["PO 2015", bed15],
  ] as const) {
    it(`${name}: passes the eight modules, with the thesis where it is written here`, () => {
      expect(planCheck(bed, all.map(planned), [], "withoutThesis").ok).toBe(true);
      expect(planCheck(bed, [...all, "PHIL-BE 09"].map(planned), [], "withThesis").ok).toBe(true);
    });

    it(`${name}: weights all graded modules by their CP, without the thesis, cut to one decimal`, () => {
      // (15 · 2,0 + 9 · (1,7 + 2,3 + 1,0 + 1,3 + 2,7 + 1,7) + 12 · 2,0) / 81 = 150,3 / 81 = 1,855…, cut to 1,8.
      const grade = overallGrade(bed, transcript, "withThesis");
      expect(grade.missing).toEqual([]);
      expect(grade.grade).toBe(1.8);
    });
  }

  it("allows the M.Ed. modules in advance: 19 CP under the PO 2026, 22 under the PO 2015", () => {
    expect(studyRulesOf("bed-philosophie-ethik-po2026")?.additional?.maxEcts).toBe(19);
    expect(studyRulesOf("bed-philosophie-ethik-po2015")?.additional?.maxEcts).toBe(22);
    expect(studyRulesOf("bed-philosophie-ethik-po2015")?.po.until).toBe("2031-09-30");
  });
});

describe("M.Ed. Philosophie/Ethik, PO 2026", () => {
  it("takes the Qualifikationsmodul without the thesis and the 8-CP module with the 18-CP thesis module", () => {
    expect(planCheck(med26, ["PHIL-ME_01", "PHIL-ME_03", "PHIL-ME_02b"].map(planned), [], "withoutThesis").ok).toBe(
      true,
    );
    const withThesis = planCheck(
      med26,
      ["PHIL-ME_01", "PHIL-ME_03", "PHIL-ME_02a", "MEDPHIL-PHIL-ME_04"].map(planned),
      [],
      "withThesis",
    );
    expect(withThesis.ok).toBe(true);
    expect(med26.rules.withThesis?.thesis).toBe("MEDPHIL-PHIL-ME_04");
  });

  it("weights the modules by their CP without the thesis module, cut to one decimal", () => {
    const without = [passed("PHIL-ME_01", 1.3), passed("PHIL-ME_03", 2.0), passed("PHIL-ME_02b", 1.7)];
    // (11 · 1,3 + 6 · 2,0 + 11 · 1,7) / 28 = 45 / 28 = 1,607…, cut to 1,6.
    expect(overallGrade(med26, without, "withoutThesis").grade).toBe(1.6);
    const withThesis = [
      passed("PHIL-ME_01", 1.3),
      passed("PHIL-ME_03", 2.0),
      passed("PHIL-ME_02a", 2.3),
      passed("MEDPHIL-PHIL-ME_04", 1.0),
    ];
    // (11 · 1,3 + 6 · 2,0 + 8 · 2,3) / 25 = 44,7 / 25 = 1,788, cut to 1,7.
    expect(overallGrade(med26, withThesis, "withThesis").grade).toBe(1.7);
  });
});

describe("M.Ed. Philosophie/Ethik, PO 2018", () => {
  it("passes the three modules and keeps the 15-CP Masterarbeit under its printed code", () => {
    expect(
      planCheck(med18, ["PHIL-ME_01", "PHIL-ME_02", "PHIL-ME_03", "PHIL-ME_04"].map(planned), [], "withThesis").ok,
    ).toBe(true);
    expect(med18.modules.find((m) => m.code === "PHIL-ME_04")?.ects).toBe(15);
    expect(studyRulesOf("med-philosophie-ethik-po2018")?.po.until).toBe("2030-03-31");
  });

  it("a title printing PHIL-ME_04 finds each PO's own thesis module, the PO 2026's under its prefix", () => {
    expect(catalogModuleInText(med26, "PHIL-ME_04 Masterarbeit in Philosophie/Ethik")?.code).toBe("MEDPHIL-PHIL-ME_04");
    expect(catalogModuleInText(med18, "PHIL-ME_04 Masterarbeit")?.code).toBe("PHIL-ME_04");
    expect(catalogModuleInText(med18, "MEDPHIL-PHIL-ME_04 Masterarbeit")).toBeNull();
    expect(moduleShortCode(med26, "MEDPHIL-PHIL-ME_04")).toBe("PHIL-ME_04");
  });

  it("recommends PHIL-ME_01 and PHIL-ME_03 where both PO 2018 plans have them, before the thesis is chosen; PO 2026 in the 1st", () => {
    const semester = (catalog: ProgrammeCatalog, code: string) =>
      catalog.modules.find((m) => m.code === code)?.recommendedSemester;
    expect([semester(med18, "PHIL-ME_01"), semester(med18, "PHIL-ME_03")]).toEqual([2, 4]);
    expect([semester(med26, "PHIL-ME_01"), semester(med26, "PHIL-ME_03")]).toEqual([1, 1]);
  });
});

describe("the M.Ed. Masterarbeit in Philosophie/Ethik", () => {
  it("asks the Schulpraxissemester passed next to the BT's own condition (AT M.Ed. § 15 S. 1 Nr. 4), in both POs", () => {
    for (const id of ["med-philosophie-ethik-po2018", "med-philosophie-ethik-po2026"]) {
      const admission = studyRulesOf(id)?.thesis?.admission;
      expect(admission?.wording).toMatch(/Schulpraxissemester bestanden$/);
      expect(admission?.sources).toEqual(expect.arrayContaining([atMed("§ 15 Nr. 4"), atMed("§ 15 Nr. 5")]));
    }
  });
});

describe("B.A. Philosophie, Hauptfach", () => {
  const base = ["PHIL-BA 01", "PHIL-BA 02", "PHIL-BA 03", "PHIL-BA 04", "PHIL-BA 05", "PHIL-BA_HF 11", "PHIL-BA_HF 12"];

  it("passes three Aufbaumodule and 21 CP überfachliche Kompetenzen: 120 CP", () => {
    const check = planCheck(
      hf26,
      [...base, "PHIL-BA 06", "PHIL-BA 07", "PHIL-BA 10"].map(planned),
      [keySkills],
      "standard",
    );
    expect(failing(check)).toEqual([]);
    expect(check.ok).toBe(true);
  });

  it("fails with two Aufbaumodule and without the überfachliche Kompetenzen", () => {
    expect(failing(planCheck(hf26, [...base, "PHIL-BA 06", "PHIL-BA 07"].map(planned), [], "standard"))).toEqual([
      ["advanced", "under"],
      ["keySkills", "under"],
    ]);
  });

  it("PO 2026: PHIL-BA 01 by the end of the 3rd semester, a module deadline; the PO 2021 sets none", () => {
    for (const part of [hf26, nf26]) {
      expect(part.rules.standard?.orientation).toMatchObject({
        kind: "moduleDeadline",
        modules: ["PHIL-BA 01"],
        deadlineStudySemester: 3,
      });
    }
    const data = (catalog: ProgrammeCatalog, modules: ModuleState[]) => ({
      catalog,
      calendar,
      profile: profile({ track: "standard" }),
      modules,
      courses: [],
    });
    expect(ectsSummary(data(hf26, []), "2027-03-01").orientation).toMatchObject({ ects: 0, met: false });
    expect(ectsSummary(data(hf26, [passed("PHIL-BA 01", 2.3)]), "2027-03-01").orientation).toMatchObject({
      ects: 15,
      met: true,
    });
    expect(hf21.rules.standard?.orientation).toBeUndefined();
  });

  const graded = [
    passed("PHIL-BA 01", 2.0),
    passed("PHIL-BA 02", 1.0),
    passed("PHIL-BA 03", 1.7),
    passed("PHIL-BA 04", 2.3),
    passed("PHIL-BA 05", 1.3),
    passed("PHIL-BA 06", 2.0),
    passed("PHIL-BA 07", 1.7),
    passed("PHIL-BA 08", 1.0),
    passed("PHIL-BA_HF 12", 1.3),
  ];

  it("the Abschlussmodul 30 %, the other graded modules 70 % by their CP, PHIL-BA_HF 11 ungraded in both POs; two decimals", () => {
    const transcript = [...graded, passed("PHIL-BA_HF 11")];
    // Rest (15 · 2,0 + 9 · 6,3 + 9 · 4,7) / 78 = 129 / 78 = 1,6538…; 0,7 · 1,6538… + 0,3 · 1,3 = 1,5476…, cut to 1,54.
    for (const hf of [hf26, hf21]) expect(overallGrade(hf, transcript, "standard", [keySkills]).grade).toBe(1.54);
  });

  it("PO 2026 keeps PHIL-BA_HF 11 the PO 2021's module: ungraded, 9 CP, no prefix", () => {
    const module = (catalog: ProgrammeCatalog) => catalog.modules.find((m) => m.code === "PHIL-BA_HF 11");
    for (const hf of [hf26, hf21]) expect(module(hf)).toMatchObject({ ects: 9, graded: false });
    expect(hf26.codePrefix).toBeUndefined();
  });
});

describe("B.A. Philosophie, Nebenfach, PO 2026", () => {
  it("passes PHIL-BA 01, three Grundlagenmodule and two Aufbaumodule, and fails with all four Grundlagenmodule", () => {
    const states = ["PHIL-BA 01", "PHIL-BA 02", "PHIL-BA 03", "PHIL-BA 04", "PHIL-BA 06", "PHIL-BA 07"];
    expect(planCheck(nf26, states.map(planned), [], "standard").ok).toBe(true);
    expect(failing(planCheck(nf26, [...states, "PHIL-BA 05"].map(planned), [], "standard"))).toEqual([
      ["basics", "over"],
    ]);
  });

  it("weights all graded modules by their CP, cut to two decimals", () => {
    const transcript = [
      passed("PHIL-BA 01", 2.0),
      passed("PHIL-BA 02", 1.0),
      passed("PHIL-BA 03", 1.7),
      passed("PHIL-BA 04", 2.3),
      passed("PHIL-BA 06", 1.3),
      passed("PHIL-BA 07", 2.0),
    ];
    // (15 · 2,0 + 9 · (1,0 + 1,7 + 2,3 + 1,3 + 2,0)) / 60 = 104,7 / 60 = 1,745, cut to 1,74.
    expect(overallGrade(nf26, transcript, "standard").grade).toBe(1.74);
  });
});

describe("degrees with Philosophie", () => {
  it("B.A. Philosophie with Nebenfach BWL: Hauptfach 99 : Nebenfach 60, cut to one decimal", () => {
    const degree = catalogOf({ programme: "hf-philosophie-po2026", parts: ["hf-philosophie-po2026", "nf-bwl-po2023"] });
    expect(degree.id).toBe("krpo2021:hf-philosophie-po2026+nf-bwl-po2023");
    const states = [
      passed("PHIL-BA 01", 2.0),
      passed("PHIL-BA 02", 1.0),
      passed("PHIL-BA 03", 1.7),
      passed("PHIL-BA 04", 2.3),
      passed("PHIL-BA 05", 1.3),
      passed("PHIL-BA 06", 2.0),
      passed("PHIL-BA 07", 1.7),
      passed("PHIL-BA 08", 1.0),
      passed("PHIL-BA_HF 11"),
      passed("PHIL-BA_HF 12", 1.3),
      passed("B110", 2.0),
      passed("S100", 1.0),
    ];
    const grade = overallGrade(degree, states, degree.undecidedTrack);
    // Hauptfach 1,54 (as above); Nebenfach (6 · 2,0 + 6 · 1,0) / 12 = 1,5; (99 · 1,54 + 60 · 1,5) / 159 = 1,524… → 1,5.
    expect(grade.parts?.map((p) => [p.part, p.mean])).toEqual([
      [0, 1.54],
      [1, 1.5],
    ]);
    expect(grade.grade).toBe(1.5);
  });

  it("M.Ed. Philosophie/Ethik with Wirtschaftswissenschaft, thesis module in Philosophie: its grade is the thesis's 14 %", () => {
    const degree = catalogOf({
      programme: "med-philosophie-ethik-po2026",
      parts: ["med-philosophie-ethik-po2026", "med-wirtschaftswissenschaft-po2018"],
    });
    const states = [
      passed("PHIL-ME_01", 1.3),
      passed("PHIL-ME_03", 2.0),
      passed("PHIL-ME_02a", 2.3),
      passed("MEDPHIL-PHIL-ME_04", 1.0),
      passed("L401", 2.0),
      passed("L402", 1.0),
    ];
    const grade = overallGrade(degree, states, "withThesis+withoutThesis");
    // Philosophie/Ethik 44,7 / 25 = 1,788 → 1,7; Wirtschaftswissenschaft (6 · 2,0 + 6 · 1,0) / 12 = 1,5; thesis module 1,0. Without
    // grades in the Bildungswissenschaften the weights scale to 0,68: (0,27 · 1,7 + 0,27 · 1,5 + 0,14 · 1,0) / 0,68 = 1,476… → 1,4.
    expect(grade.parts?.filter((p) => p.mean !== null).map((p) => [p.part, p.mean])).toEqual([
      [0, 1.7],
      [1, 1.5],
      ["thesis", 1],
    ]);
    expect(grade.grade).toBe(1.4);
  });
});
