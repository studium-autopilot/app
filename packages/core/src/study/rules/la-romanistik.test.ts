/**
 * The Lehramt subjects Französisch and Spanisch (B.Ed. PO 2015 and 2022, M.Ed. PO 2022) with invented students: a complete plan
 * passes with and without the thesis, two Romance languages share the Fachwissenschaftlicher Einstieg, a typical mistake fails,
 * small transcripts give the Fachnote worked out by hand (CP-weighted, the PO 2015's and the M.Ed.'s factors, one decimal cut,
 * the thesis outside), and a composed B.Ed. with both languages gives the Gesamtnote. No Orientierungsprüfung (AT B.Ed. § 6d).
 */
import { describe, expect, it } from "vitest";
import bedFra2015Json from "../../../data/catalogs/bed-franzoesisch-po2015.json";
import bedFra2022Json from "../../../data/catalogs/bed-franzoesisch-po2022.json";
import bedSpa2015Json from "../../../data/catalogs/bed-spanisch-po2015.json";
import bedSpa2022Json from "../../../data/catalogs/bed-spanisch-po2022.json";
import medFra2022Json from "../../../data/catalogs/med-franzoesisch-po2022.json";
import medSpa2022Json from "../../../data/catalogs/med-spanisch-po2022.json";
import { isModuleCode, moduleCodeInText } from "../../moduleCode";
import { catalogOf } from "../catalog/degree";
import type { ModuleState } from "../plan/status";
import { atMed } from "../regulations/lehramtSources";
import { studyRulesOf } from "../regulations/registry";
import { calendar, profile } from "../testFixtures";
import { ectsSummary } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import { trackRules } from "./track";
import type { ProgrammeCatalog } from "./types";

const bedFra2015 = bedFra2015Json as unknown as ProgrammeCatalog;
const bedFra2022 = bedFra2022Json as unknown as ProgrammeCatalog;
const bedSpa2015 = bedSpa2015Json as unknown as ProgrammeCatalog;
const bedSpa2022 = bedSpa2022Json as unknown as ProgrammeCatalog;
const medFra2022 = medFra2022Json as unknown as ProgrammeCatalog;
const medSpa2022 = medSpa2022Json as unknown as ProgrammeCatalog;

const planned = (...codes: string[]): ModuleState[] => codes.map((code) => ({ code, status: "planned" }));
const passed = (code: string, grade?: number): ModuleState => ({
  code,
  status: "passed",
  ...(grade !== undefined ? { grade } : {}),
});
const failing = (check: ReturnType<typeof planCheck>) =>
  check.blocks.filter((b) => b.state !== "ok").map((b) => b.block);
// The subjects' blocks only: the Bildungswissenschaften' blocks, once bundled, are empty in these plans.
const total = (check: ReturnType<typeof planCheck>) =>
  check.blocks.filter((b) => !b.block.startsWith("bed-bildungswissenschaften")).reduce((sum, b) => sum + b.ects, 0);
const bed2022Subject = (lang: "FRA" | "SPA") =>
  ["L I", "L II", "S I", "S II", "P I", "P II", "P III", "FD"].map((m) => `${lang}_BE_${m}`);

describe("B.Ed. Französisch and Spanisch, PO 2022", () => {
  it("passes a complete plan with 81 CP, or 87 with the Bachelorarbeit, in either language", () => {
    for (const [catalog, lang] of [
      [bedFra2022, "FRA"],
      [bedSpa2022, "SPA"],
    ] as const) {
      const subject = [...bed2022Subject(lang), `${lang}_BE_FWE`, `${lang}_BE_L III`, `${lang}_BE_S III K`];
      const without = planCheck(catalog, planned(...subject), [], "withoutThesis");
      expect(failing(without)).toEqual([]);
      expect(total(without)).toBe(81);
      const withThesis = planCheck(catalog, planned(...subject, `${lang}_BE_BA`), [], "withThesis");
      expect(withThesis.ok).toBe(true);
      expect(total(withThesis)).toBe(87);
    }
  });

  it("takes both Schwerpunktmodule instead of the Fachwissenschaftlicher Einstieg in the second Romance language (BT § 3 Abs. 2 S. 5)", () => {
    const spanish = [...bed2022Subject("SPA"), "SPA_BE_L III", "SPA_BE_S III"];
    expect(failing(planCheck(bedSpa2022, planned(...spanish), [], "withoutThesis"))).toEqual([]);
  });

  it("misses 6 CP where the Fachwissenschaftlicher Einstieg is left out without a second Romance language", () => {
    const check = planCheck(
      bedFra2022,
      planned(...bed2022Subject("FRA"), "FRA_BE_L III", "FRA_BE_S III K"),
      [],
      "withoutThesis",
    );
    expect(check.ok).toBe(false);
    expect(total(check)).toBe(75);
  });

  it("pairs a Schwerpunktmodul of one field with one of the other, never two of Literatur- und Kulturwissenschaft (BT § 3 Abs. 2 S. 4)", () => {
    for (const [catalog, lang] of [
      [bedFra2022, "FRA"],
      [bedSpa2022, "SPA"],
    ] as const) {
      const codes = [...bed2022Subject(lang), `${lang}_BE_FWE`, `${lang}_BE_L III`, `${lang}_BE_L III K`];
      const check = planCheck(catalog, planned(...codes), [], "withoutThesis");
      expect(failing(check)).toEqual(["literature", "linguistics"]);
    }
  });

  it("gives the Fachnote by CP with one decimal, the ungraded Einstieg and the thesis outside (BT § 8)", () => {
    const states = [
      passed("FRA_BE_L I", 2.0),
      passed("FRA_BE_S II", 1.3),
      passed("FRA_BE_FWE"),
      passed("FRA_BE_L III", 1.7),
      passed("FRA_BE_BA", 1.0),
    ];
    // (6 · 2,0 + 9 · 1,3 + 12 · 1,7) / 27 = 44,1 / 27 = 1,633…, cut to 1,6.
    expect(overallGrade(bedFra2022, states, "withThesis").grade).toBe(1.6);
  });

  it("has no Orientierungsprüfung", () => {
    const summary = ectsSummary(
      {
        catalog: bedSpa2022,
        calendar,
        profile: profile({ track: "withoutThesis" }),
        modules: [passed("SPA_BE_S I", 2.0)],
        courses: [],
      },
      "2027-03-01",
    );
    expect(summary.orientation).toBeNull();
  });
});

describe("B.Ed. Französisch and Spanisch, PO 2015", () => {
  const subject = (lang: "FRA" | "SPA") =>
    ["LKW I", "LKW II", "SW I", "SW II", "SP I", "SP II", "SP III", "FD", "LKW IIIb", "SW IIIa"].map(
      (m) => `${lang}_BE_${m}`,
    );

  it("passes a complete plan with 81 CP, or 87 with the Bachelorarbeit", () => {
    expect(failing(planCheck(bedFra2015, planned(...subject("FRA")), [], "withoutThesis"))).toEqual([]);
    expect(total(planCheck(bedSpa2015, planned(...subject("SPA"), "SPA_BE_BA"), [], "withThesis"))).toBe(87);
  });

  it("takes one of LKW IIIa/IIIb and one of SW IIIa/IIIb, never both of one field (BT § 3 as amended 2016)", () => {
    const codes = subject("FRA").map((code) => (code === "FRA_BE_SW IIIa" ? "FRA_BE_LKW IIIa" : code));
    expect(failing(planCheck(bedFra2015, planned(...codes), [], "withoutThesis"))).toEqual([
      "literature",
      "linguistics",
    ]);
  });

  it("leaves out the first year and weighs LKW IIIa/b, SW IIIa/b and the Fachdidaktik double, SP III once (BT § 8 as amended 2016)", () => {
    const states = [
      passed("SPA_BE_SP I", 1.0),
      passed("SPA_BE_LKW II", 2.0),
      passed("SPA_BE_SP III", 3.0),
      passed("SPA_BE_SW IIIa", 1.3),
      passed("SPA_BE_FD", 2.3),
    ];
    // (9 · 2,0 + 6 · 3,0 + 2 · 12 · 1,3 + 2 · 9 · 2,3) / (9 + 6 + 24 + 18) = 108,6 / 57 = 1,905…, cut to 1,9; SP I counts nowhere.
    expect(overallGrade(bedSpa2015, states, "withoutThesis").grade).toBe(1.9);
  });
});

describe("M.Ed. Französisch and Spanisch, PO 2022", () => {
  it("passes a complete plan with 28 CP, or 43 with the Masterarbeit", () => {
    const french = planned("FRA_MED_FD", "FRA_MED_S", "FRA_MED_LK", "FRA_MED_WV");
    expect(failing(planCheck(medFra2022, french, [], "withoutThesis"))).toEqual([]);
    const spanish = planCheck(
      medSpa2022,
      planned("SPA_MED_FD", "SPA_MED_L", "SPA_MED_SK", "SPA_MED_WV", "SPA_MED_MA"),
      [],
      "withThesis",
    );
    expect(spanish.ok).toBe(true);
    expect(total(spanish)).toBe(43);
  });

  it("misses the Komplementärmodul where both Schwerpunkte are planned", () => {
    expect(
      failing(
        planCheck(medFra2022, planned("FRA_MED_FD", "FRA_MED_S", "FRA_MED_L", "FRA_MED_WV"), [], "withoutThesis"),
      ),
    ).toContain("complement");
  });

  it("weighs the Schwerpunkt twice and the Wissenschaftliche Vernetzung three times its CP, the Masterarbeit outside (BT § 8)", () => {
    const states = [
      passed("FRA_MED_FD", 2.0),
      passed("FRA_MED_S", 1.0),
      passed("FRA_MED_LK", 2.7),
      passed("FRA_MED_WV", 1.7),
      passed("FRA_MED_MA", 1.0),
    ];
    // (6 · 2,0 + 2 · 9 · 1,0 + 6 · 2,7 + 3 · 7 · 1,7) / (6 + 18 + 6 + 21) = 81,9 / 51 = 1,605…, cut to 1,6.
    expect(overallGrade(medFra2022, states, "withThesis").grade).toBe(1.6);
  });

  it("admits to the Masterarbeit with the BT's modules and the Schulpraxissemester passed (AT M.Ed. § 15 S. 1 Nr. 4 and 5)", () => {
    for (const id of ["med-franzoesisch-po2022", "med-spanisch-po2022"]) {
      const admission = studyRulesOf(id)?.thesis?.admission;
      expect(admission?.wording).toMatch(/bestandene Schulpraxissemester$/);
      expect(admission?.sources).toEqual(expect.arrayContaining([atMed("§ 15 Nr. 4"), atMed("§ 15 Nr. 5")]));
    }
  });
});

describe("module codes", () => {
  it("knows every code of the six catalogs, and the Komplementärmodul's ' K' in text", () => {
    for (const catalog of [bedFra2015, bedFra2022, bedSpa2015, bedSpa2022, medFra2022, medSpa2022]) {
      for (const m of catalog.modules) expect(isModuleCode(m.code), m.code).toBe(true);
    }
    expect(moduleCodeInText("FRA_BE_L III K Literatur- und Kulturwissenschaft III K")).toBe("FRA_BE_L III K");
    expect(moduleCodeInText("SPA_BE_L III Literatur- und Kulturwissenschaft III")).toBe("SPA_BE_L III");
    expect(moduleCodeInText("Übung Diachronie (SPA_BE_SW IIIb)")).toBe("SPA_BE_SW IIIb");
  });

  it("reads a word after a code as a word, not as the Komplementärmodul's K (regression)", () => {
    expect(moduleCodeInText("FRA_BE_L III Kulturwissenschaft II")).toBe("FRA_BE_L III");
    expect(moduleCodeInText("FRA_BE_L III K2")).toBeNull();
    expect(moduleCodeInText("SPA_BE_S III K3 Sprachwissenschaft")).toBeNull();
    expect(moduleCodeInText("SPA_BE_S III Kurs")).toBe("SPA_BE_S III");
    expect(moduleCodeInText("FRA_BE_S Iberische Halbinsel")).toBeNull();
    expect(moduleCodeInText("FRA_MED_Literatur")).toBeNull();
    expect(isModuleCode("FRA_BE_L III Ku")).toBe(false);
  });
});

describe("composed B.Ed. Französisch and Spanisch", () => {
  const ids: [string, string] = ["bed-franzoesisch-po2022", "bed-spanisch-po2022"];
  const degree = catalogOf({ programme: ids[0], parts: ids });
  const inFrench = degree.tracks.find((t) => t.name === "Bachelorarbeit in Französisch")?.id ?? "";

  it("passes with the Einstieg in Französisch and both Schwerpunktmodule in Spanisch", () => {
    const modules = [
      ...bed2022Subject("FRA"),
      "FRA_BE_FWE",
      "FRA_BE_S III",
      "FRA_BE_L III K",
      "FRA_BE_BA",
      ...bed2022Subject("SPA"),
      "SPA_BE_L III",
      "SPA_BE_S III",
    ];
    const check = planCheck(degree, planned(...modules), [], inFrench);
    // The Bildungswissenschaften' blocks, once bundled, are still empty here.
    expect(failing(check).filter((block) => !block.startsWith("bed-bildungswissenschaften"))).toEqual([]);
    expect(total(check)).toBe(81 + 81 + 6);
  });

  it("weighs the two Fachnoten 43 : 43 and the Bachelorarbeit 5 while the Bildungswissenschaften have no grade", () => {
    const grade = overallGrade(
      degree,
      [passed("FRA_BE_L I", 2.0), passed("FRA_BE_S II", 1.3), passed("SPA_BE_FD", 1.0), passed("FRA_BE_BA", 2.0)],
      inFrench,
    );
    // Französisch (6 · 2,0 + 9 · 1,3) / 15 = 1,58 → 1,5; Spanisch 1,0; (43 · 1,5 + 43 · 1,0 + 5 · 2,0) / 91 = 117,5 / 91 = 1,291… → 1,2.
    expect(grade.parts?.filter((p) => p.mean !== null).map((p) => p.mean)).toEqual([1.5, 1, 2]);
    expect(grade.grade).toBe(1.2);
  });

  it("caps the Vorleistungen Masterstudium at the frame's 24 CP for the degree, not the sum of the parts' 6 + 6", () => {
    // BT IV B.Ed. § 1 Abs. 2 S. 1 (AmtlBek 19/2020 S. 366): up to 24 CP in both subjects and the Bildungswissenschaften together;
    // each language's own BT offers 6 of them.
    expect(trackRules(bedFra2022, "withThesis").additionalMaxEcts).toBe(6);
    for (const track of degree.tracks) expect(trackRules(degree, track.id).additionalMaxEcts, track.id).toBe(24);
  });
});
