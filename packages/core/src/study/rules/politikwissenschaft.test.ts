/**
 * Politikwissenschaft as Hauptfach and Nebenfach of the Kombinationsstudiengang B.A. (KRPO 2021) and as Lehramt subject in the B.Ed.
 * and M.Ed., all in the versions from WS 2024/25, with invented students: a complete plan passes, a typical mistake fails, each
 * part's Fachnote is worked out by hand from its Besonderer Teil, and the B.A. parts' first module deadline (M1 and M2 by the end
 * of FS 3) is their rule of Fristmodule (`moduleDeadline`, KRPO § 32), no Orientierungsprüfung. Composed degrees: the Hauptfach
 * with the Nebenfach BWL (KRPO, 99 : 60) and the B.Ed. subject with Wirtschaftswissenschaft (AT B.Ed. 2015, 43 % each and the
 * thesis 5 %).
 */
import { describe, expect, it } from "vitest";
import bedJson from "../../../data/catalogs/bed-politikwissenschaft-po2024.json";
import hfJson from "../../../data/catalogs/hf-politikwissenschaft-po2024.json";
import medJson from "../../../data/catalogs/med-politikwissenschaft-po2024.json";
import nfJson from "../../../data/catalogs/nf-politikwissenschaft-po2024.json";
import { catalogOf } from "../catalog/degree";
import { catalogModuleInText } from "../catalog/lookup";
import type { ModuleState } from "../plan/status";
import { examProcedureOf } from "../regulations/registry";
import { calendar, profile } from "../testFixtures";
import { catalogIssues } from "./check";
import type { OwnCourse } from "./ects";
import { ectsSummary } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import type { ProgrammeCatalog, TrackRules } from "./types";

const hf = hfJson as unknown as ProgrammeCatalog;
const nf = nfJson as unknown as ProgrammeCatalog;
const bed = bedJson as unknown as ProgrammeCatalog;
const med = medJson as unknown as ProgrammeCatalog;

const planned = (code: string): ModuleState => ({ code, status: "planned" });
const passed = (code: string, grade?: number): ModuleState => ({
  code,
  status: "passed",
  ...(grade !== undefined ? { grade } : {}),
});
const course = (id: string, ects: number): OwnCourse => ({
  id,
  title: `Kurs ${id}`,
  ects,
  passed: true,
  block: "keySkills",
});
const asAdditional = (states: readonly ModuleState[], code: string) =>
  states.map((s) => (s.code === code ? { ...s, additional: true } : s));
const failing = (check: ReturnType<typeof planCheck>) =>
  check.blocks.filter((b) => b.state !== "ok").map((b) => [b.block, b.state]);
const summary = (catalog: ProgrammeCatalog, modules: ModuleState[], track = "standard") =>
  ectsSummary({ catalog, calendar, profile: profile({ track }), modules, courses: [] }, "2027-03-01");

describe("B.A. Politikwissenschaft Hauptfach, PO 2024", () => {
  const compulsory = ["POL-M1", "POL-M2", "POL-M3", "POL-M6", "POL-HF-M7", "POL-M8", "POL-M9", "POL-HF-M17"];
  const uebk = [course("praktikum", 9), course("sprache", 6), course("tcp", 6)];

  it("passes a complete plan: Pflicht, one Staatstätigkeit, one Profilbildung, 21 CP übK and the Abschlussmodul", () => {
    const check = planCheck(hf, [...compulsory, "POL-M4", "POL-M10"].map(planned), uebk, "standard");
    expect(failing(check)).toEqual([]);
    expect(check.ok).toBe(true);
  });

  it("fails with both M4 and M5 and only 15 CP of übK", () => {
    const check = planCheck(
      hf,
      [...compulsory, "POL-M4", "POL-M5", "POL-M10"].map(planned),
      uebk.slice(0, 2),
      "standard",
    );
    expect(failing(check)).toEqual([
      ["staatstaetigkeit", "over"],
      ["keySkills", "under"],
    ]);
  });

  it("weights the Abschlussmodul 20 % and the other graded modules 80 % by CP; M1 and the übK are ungraded (BT § 15)", () => {
    const grades: [string, number][] = [
      ["POL-M2", 2.0],
      ["POL-M3", 1.7],
      ["POL-M6", 2.3],
      ["POL-HF-M7", 2.7],
      ["POL-M8", 1.3],
      ["POL-M9", 2.0],
      ["POL-M4", 1.0],
      ["POL-M10", 1.7],
    ];
    const transcript = [
      passed("POL-M1"),
      ...grades.map(([code, grade]) => passed(code, grade)),
      passed("POL-HF-M17", 1.3),
    ];
    // 9 · (2,0 + 1,7 + 2,3 + 2,7 + 1,3 + 1,0 + 1,7) + 12 · 2,0 = 114,3 + 24,0 = 138,3; 138,3 / 75 = 1,844.
    // 0,8 · 1,844 + 0,2 · 1,3 = 1,4752 + 0,26 = 1,7352, cut to 1,73.
    expect(overallGrade(hf, transcript, "standard").grade).toBe(1.73);
  });

  it("needs M1 and M2 by the end of FS 3 (BT § 14 S. 1) and follows the KRPO", () => {
    expect(summary(hf, [passed("POL-M1")]).orientation).toMatchObject({
      kind: "moduleDeadline",
      ects: 9,
      required: 18,
      met: false,
    });
    expect(summary(hf, [passed("POL-M1"), passed("POL-M2", 2.3)]).orientation).toMatchObject({ ects: 18, met: true });
    expect(examProcedureOf("hf-politikwissenschaft-po2024")?.id).toBe("krpo2021-uni");
  });
});

describe("B.A. Politikwissenschaft Nebenfach, PO 2024", () => {
  const compulsory = ["POL-M1", "POL-M2", "POL-M7"];

  it("passes a complete plan with four Wahlpflicht modules", () => {
    const check = planCheck(nf, [...compulsory, "POL-M3", "POL-M4", "POL-M10", "POL-M16"].map(planned), [], "standard");
    expect(failing(check)).toEqual([]);
    expect(check.ok).toBe(true);
  });

  it("fails with five Wahlpflicht modules", () => {
    const check = planCheck(
      nf,
      [...compulsory, "POL-M3", "POL-M4", "POL-M5", "POL-M10", "POL-M16"].map(planned),
      [],
      "standard",
    );
    expect(failing(check)).toEqual([["wahlpflicht", "over"]]);
  });

  it("takes the CP-weighted mean of all graded modules (BT § 11)", () => {
    const transcript = [
      passed("POL-M1"),
      passed("POL-M2", 2.0),
      passed("POL-M7", 1.7),
      passed("POL-M3", 2.3),
      passed("POL-M4", 1.0),
      passed("POL-M10", 3.0),
      passed("POL-M16", 1.3),
    ];
    // 9 · 2,0 + 6 · 1,7 + 9 · 2,3 + 9 · 1,0 + 9 · 3,0 + 9 · 1,3 = 96,6; 96,6 / 51 = 1,8941…, cut to 1,89.
    expect(overallGrade(nf, transcript, "standard").grade).toBe(1.89);
  });

  it("needs M1 and M2 by the end of FS 3 (BT § 10 S. 1)", () => {
    expect(summary(nf, [passed("POL-M1"), passed("POL-M2", 2.0)]).orientation).toMatchObject({
      kind: "moduleDeadline",
      ects: 18,
      required: 18,
      met: true,
    });
  });
});

describe("B.A. Politikwissenschaft PO 2024, recommended semesters", () => {
  it("recommends a module offered once a year in a semester of that term, for a winter start", () => {
    for (const catalog of [hf, nf]) {
      for (const module of catalog.modules) {
        if (module.offered.length !== 1) continue;
        expect([module.code, module.recommendedSemester % 2 === 1 ? "winter" : "summer"]).toEqual([
          module.code,
          module.offered[0],
        ]);
      }
    }
  });
});

describe("Politikwissenschaft PO 2024, module codes in titles", () => {
  // The handbooks print M1 ... M18; the catalogs write POL- before them (codePrefix), as the Peace Research M.A. writes PIR-.
  it("finds the student's module by the handbook's printed code, alone and in a degree", () => {
    expect(catalogModuleInText(hf, "M2 Deutschland und die Europäische Union (Vorlesung)")?.code).toBe("POL-M2");
    expect(catalogModuleInText(nf, "Seminar zu M7, Gruppe 2")?.code).toBe("POL-M7");
    expect(catalogModuleInText(bed, "M18 Fachdidaktik (WiSe 2026/27)")?.code).toBe("POL-M18");
    const degree = catalogOf({
      programme: "hf-politikwissenschaft-po2024",
      parts: ["hf-politikwissenschaft-po2024", "nf-bwl-po2023"],
    });
    expect(catalogModuleInText(degree, "M3 Comparative Politics")?.code).toBe("POL-M3");
    // A number the catalog writes under another prefix (the Hauptfach's own module 7) isn't found by the printed M7.
    expect(catalogModuleInText(hf, "M7 Methoden der Politikwissenschaft")).toBeNull();
  });
});

describe("B.Ed. Lehramt Gymnasium, Fach Politikwissenschaft (from WS 2024/25)", () => {
  const modules = ["POL-M1", "POL-M2", "POL-M3", "POL-M4", "POL-M5", "POL-M6", "POL-M7", "POL-M8", "POL-M18"];

  it("passes a complete plan with and without the Bachelorarbeit in Politikwissenschaft", () => {
    expect(planCheck(bed, modules.map(planned), [], "withoutThesis").ok).toBe(true);
    expect(planCheck(bed, [...modules, "POL-BED-M17"].map(planned), [], "withThesis").ok).toBe(true);
  });

  it("fails a plan that takes the Fachdidaktik as a Zusatzleistung", () => {
    expect(failing(planCheck(bed, asAdditional(modules.map(planned), "POL-M18"), [], "withoutThesis"))).toEqual([
      ["fachdidaktik", "under"],
    ]);
  });

  it("forms the Fachnote from M2 to M5, M7 and M8 by CP, with one decimal cut; M1, M6, M18 and the thesis don't count", () => {
    const transcript = [
      passed("POL-M1"),
      passed("POL-M2", 2.0),
      passed("POL-M3", 1.7),
      passed("POL-M4", 2.3),
      passed("POL-M5", 1.0),
      passed("POL-M6", 1.0),
      passed("POL-M7", 2.7),
      passed("POL-M8", 1.3),
      passed("POL-M18", 1.0),
      passed("POL-BED-M17", 1.0),
    ];
    // 9 · (2,0 + 1,7 + 2,3 + 1,0 + 1,3) + 6 · 2,7 = 74,7 + 16,2 = 90,9; 90,9 / 51 = 1,782…, cut to 1,7.
    expect(overallGrade(bed, transcript, "withThesis").grade).toBe(1.7);
  });

  it("allows 36 CP of M.Ed. modules in advance and follows the AT B.Ed.", () => {
    expect(summary(bed, [], "withoutThesis")).toMatchObject({ additionalMax: 36, orientation: null });
    expect(examProcedureOf("bed-politikwissenschaft-po2024")?.id).toBe("bed2015");
  });
});

describe("M.Ed. Lehramt Gymnasium, Fach Politikwissenschaft (from WS 2024/25)", () => {
  const compulsory = ["MEDPOL-5", "MEDPOL-6", "MEDPOL-7"];

  it("passes a complete plan with one of modules 1 to 4, with and without the Masterarbeit", () => {
    expect(planCheck(med, ["MEDPOL-2", ...compulsory].map(planned), [], "withoutThesis").ok).toBe(true);
    expect(planCheck(med, ["MEDPOL-2", ...compulsory, "MEDPOL-8"].map(planned), [], "withThesis").ok).toBe(true);
  });

  it("fails with two of modules 1 to 4", () => {
    expect(failing(planCheck(med, ["MEDPOL-1", "MEDPOL-2", ...compulsory].map(planned), [], "withoutThesis"))).toEqual([
      ["wahlpflicht", "over"],
    ]);
  });

  it("leaves the Masterarbeit out of the Fachnote (BT § 7)", () => {
    const transcript = [
      passed("MEDPOL-2", 1.7),
      passed("MEDPOL-5", 2.3),
      passed("MEDPOL-6"),
      passed("MEDPOL-7", 1.0),
      passed("MEDPOL-8", 1.0),
    ];
    // (9 · 1,7 + 9 · 2,3 + 6 · 1,0) / 24 = 42 / 24 = 1,75, cut to 1,7.
    expect(overallGrade(med, transcript, "withThesis").grade).toBe(1.7);
    expect(examProcedureOf("med-politikwissenschaft-po2024")?.id).toBe("med2018");
  });
});

describe("composed degrees with Politikwissenschaft", () => {
  it("B.A. with Hauptfach Politikwissenschaft and Nebenfach BWL: the Fachnoten 99 : 60, cut to one decimal", () => {
    const degree = catalogOf({
      programme: "hf-politikwissenschaft-po2024",
      parts: ["hf-politikwissenschaft-po2024", "nf-bwl-po2023"],
    });
    expect(degree.id).toBe("krpo2021:hf-politikwissenschaft-po2024+nf-bwl-po2023");
    expect((degree.rules.standard as TrackRules).totalEcts).toBe(180);
    expect(catalogIssues(degree)).toEqual([]);
    const transcript = [
      passed("POL-M2", 2.0),
      passed("POL-M3", 1.7),
      passed("POL-HF-M17", 1.3),
      passed("B110", 2.3),
      passed("S100", 1.7),
    ];
    const grade = overallGrade(degree, transcript, "standard");
    // Hauptfach: 0,8 · (9 · 2,0 + 9 · 1,7) / 18 + 0,2 · 1,3 = 1,48 + 0,26 = 1,74; Nebenfach BWL (2,3 + 1,7) / 2 = 2,00.
    // (99 · 1,74 + 60 · 2,00) / 159 = 292,26 / 159 = 1,838… → 1,8.
    expect(grade.parts?.map((p) => p.mean)).toEqual([1.74, 2]);
    expect(grade.grade).toBe(1.8);
  });

  it("B.Ed. with Politikwissenschaft and Wirtschaftswissenschaft: the thesis in Politik, weights scaled while the Bildungswissenschaften are missing or have no grade", () => {
    const degree = catalogOf({
      programme: "bed-politikwissenschaft-po2024",
      parts: ["bed-politikwissenschaft-po2024", "bed-wiwi-po2015"],
    });
    expect(degree.tracks.map((t) => t.name)).toEqual([
      "Bachelorarbeit in Politikwissenschaft",
      "Bachelorarbeit in Wirtschaftswissenschaft",
    ]);
    expect(catalogIssues(degree)).toEqual([]);
    const transcript = [
      passed("POL-M2", 2.0),
      passed("POL-M3", 1.7),
      passed("POL-M6", 1.0),
      passed("POL-BED-M17", 1.3),
      passed("L100", 2.3),
      passed("L101", 2.7),
    ];
    const grade = overallGrade(degree, transcript, "withThesis+withoutThesis");
    // Politik (9 · 2,0 + 9 · 1,7) / 18 = 1,85 → 1,8 (M6 doesn't count); WiWi (9 · 2,3 + 9 · 2,7) / 18 = 2,5.
    // (0,43 · 1,8 + 0,43 · 2,5 + 0,05 · 1,3) / 0,91 = 1,914 / 0,91 = 2,103… → 2,1.
    expect(grade.parts?.filter((p) => p.mean !== null).map((p) => [p.part, p.mean])).toEqual([
      [0, 1.8],
      [1, 2.5],
      ["thesis", 1.3],
    ]);
    expect(grade.grade).toBe(2.1);
  });
});
