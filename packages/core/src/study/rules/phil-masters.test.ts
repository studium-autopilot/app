/**
 * The Philosophische Fakultät's M.A. Deutsche Literatur, English Literatures and Cultures, Literatur- und Kulturtheorie and
 * Medienwissenschaft (PO 2026 and PO 2019) with invented students: a complete plan passes, a typical mistake fails, and a small
 * transcript gives the Gesamtnote worked out by hand.
 */
import { describe, expect, it } from "vitest";
import { isModuleCode, moduleCodeInText } from "../../moduleCode";
import dltJson from "../../../data/catalogs/ma-deutsche-literatur-po2022.json";
import elcJson from "../../../data/catalogs/ma-english-literatures-and-cultures-po2021.json";
import lktJson from "../../../data/catalogs/ma-literatur-und-kulturtheorie-po2022.json";
import mew2019Json from "../../../data/catalogs/ma-medienwissenschaft-po2019.json";
import mew2026Json from "../../../data/catalogs/ma-medienwissenschaft-po2026.json";
import { catalogModuleInText } from "../catalog/lookup";
import { familyOf, poChoices } from "../catalog/poChoice";
import type { ModuleState } from "../plan/status";
import { examProcedureOf, studyRulesOf } from "../regulations/registry";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import type { ProgrammeCatalog } from "./types";

const dlt = dltJson as unknown as ProgrammeCatalog;
const elc = elcJson as unknown as ProgrammeCatalog;
const lkt = lktJson as unknown as ProgrammeCatalog;
const mew2019 = mew2019Json as unknown as ProgrammeCatalog;
const mew2026 = mew2026Json as unknown as ProgrammeCatalog;

const planned = (code: string): ModuleState => ({ code, status: "planned" });
const passed = (code: string, grade?: number): ModuleState => ({
  code,
  status: "passed",
  ...(grade !== undefined ? { grade } : {}),
});
const failing = (check: ReturnType<typeof planCheck>) =>
  check.blocks.filter((b) => b.state !== "ok").map((b) => b.block);
const modelPlanCodes = (catalog: ProgrammeCatalog, track: string) => [
  ...new Set(catalog.rules[track]?.modelPlan.flatMap((entry) => (entry.kind === "module" ? [entry.code] : [])) ?? []),
];

describe("M.A. Deutsche Literatur", () => {
  const rest = ["DLT-MA-05", "DLT-MA-06", "DLT-MA-07", "DLT-MA-10"];

  it("passes three of the four Basismodule, with the Erweiterung or with the Profillinie Digital Humanities in its place", () => {
    expect(
      planCheck(
        dlt,
        ["DLT-MA-01", "DLT-MA-03", "DLT-MA-04", ...rest, "DLT-MA-08", "DLT-MA-09"].map(planned),
        [],
        "standard",
      ).ok,
    ).toBe(true);
    expect(
      planCheck(
        dlt,
        ["DLT-MA-01", "DLT-MA-02", "DLT-MA-03", ...rest, "MA-DiHu-01", "MA-DiHu-02", "MA-DiHu-03"].map(planned),
        [],
        "dh",
      ).ok,
    ).toBe(true);
  });

  it("fails all four Basismodule: they are three of four", () => {
    const check = planCheck(
      dlt,
      ["DLT-MA-01", "DLT-MA-02", "DLT-MA-03", "DLT-MA-04", ...rest, "DLT-MA-08", "DLT-MA-09"].map(planned),
      [],
      "standard",
    );
    expect(failing(check)).toEqual(["basis"]);
    expect(check.blocks.find((b) => b.block === "basis")).toMatchObject({
      ects: 36,
      count: { planned: 4, required: 3 },
      state: "over",
    });
  });

  it("weights the final module 50 % and the three Basismodule, DLT-MA-05 and the Schwerpunkt 10 % each, the Erweiterung not at all", () => {
    const transcript = [
      passed("DLT-MA-10", 1.3),
      passed("DLT-MA-01", 1.7),
      passed("DLT-MA-02", 2.0),
      passed("DLT-MA-03", 2.3),
      passed("DLT-MA-05", 1.0),
      passed("DLT-MA-06", 2.7),
      passed("DLT-MA-08"),
    ];
    // 0,5 · 1,3 + 0,3 · (1,7 + 2,0 + 2,3) / 3 + 0,1 · 1,0 + 0,1 · 2,7 = 0,65 + 0,6 + 0,1 + 0,27 = 1,62.
    expect(overallGrade(dlt, transcript, "standard").grade).toBe(1.62);
  });
});

describe("M.A. English Literatures and Cultures", () => {
  it("passes both model plans, the Digital Humanities modules taking the place of ELC-MA 06 to 08", () => {
    expect(planCheck(elc, modelPlanCodes(elc, "standard").map(planned), [], "standard").ok).toBe(true);
    expect(planCheck(elc, modelPlanCodes(elc, "dh").map(planned), [], "dh").ok).toBe(true);
    expect(modelPlanCodes(elc, "dh")).not.toContain("ELC-MA 08");
  });

  it("leaves ELC-MA 01 out of the Gesamtnote: 50 % final module, 50 % ELC-MA 02 to 05", () => {
    const transcript = [
      passed("ELC-MA 09", 1.0),
      passed("ELC-MA 02", 2.0),
      passed("ELC-MA 03", 1.7),
      passed("ELC-MA 01", 1.0),
    ];
    // 0,5 · 1,0 + 0,5 · (12 · 2,0 + 12 · 1,7) / 24 = 0,5 + 0,925 = 1,425, cut to 1,42.
    expect(overallGrade(elc, transcript, "standard").grade).toBe(1.42);
  });

  it("weights the Digital Humanities modules 3/10, 3/10 and 4/10 of 10 %", () => {
    const transcript = [
      passed("ELC-MA 09", 1.0),
      passed("ELC-MA 02", 2.0),
      passed("ELC-MA 03", 1.7),
      passed("MA-DiHu-01", 2.3),
      passed("MA-DiHu-02", 1.3),
      passed("MA-DiHu-03", 1.7),
    ];
    // 0,5 · 1,0 + 0,4 · 1,85 + 0,03 · 2,3 + 0,03 · 1,3 + 0,04 · 1,7 = 0,5 + 0,74 + 0,069 + 0,039 + 0,068 = 1,416, cut to 1,41.
    expect(overallGrade(elc, transcript, "dh").grade).toBe(1.41);
  });

  it("finds a module by its code as printed, with the space", () => {
    expect(catalogModuleInText(elc, "ELC-MA 05 Conceptualizing Literary and Cultural History II")?.code).toBe(
      "ELC-MA 05",
    );
  });
});

describe("M.A. Literatur- und Kulturtheorie", () => {
  it("passes its all-compulsory model plan and weights the final module 50 %, LKT-MA-01 to -05 10 % each", () => {
    expect(
      planCheck(
        lkt,
        [
          "LKT-MA-01",
          "LKT-MA-02",
          "LKT-MA-03",
          "LKT-MA-04",
          "LKT-MA-05",
          "LKT-MA-06",
          "LKT-MA-07",
          "LKT-MA-08",
          "LKT-MA-09",
        ].map(planned),
        [],
        "standard",
      ).ok,
    ).toBe(true);
    const transcript = [
      passed("LKT-MA-09", 1.7),
      passed("LKT-MA-01", 1.0),
      passed("LKT-MA-02", 2.0),
      passed("LKT-MA-05", 1.3),
      passed("LKT-MA-06"),
    ];
    // 0,5 · 1,7 + 0,4 · (1,0 + 2,0) / 2 + 0,1 · 1,3 = 0,85 + 0,6 + 0,13 = 1,58.
    expect(overallGrade(lkt, transcript, "standard").grade).toBe(1.58);
  });
});

describe("M.A. Medienwissenschaft", () => {
  it("PO 2026: passes its model plan and leaves the internship out of the Gesamtnote", () => {
    expect(planCheck(mew2026, modelPlanCodes(mew2026, "standard").map(planned), [], "standard").ok).toBe(true);
    const transcript = [
      passed("MEWI-MA-9", 1.3),
      passed("MEWI-MA-1", 2.0),
      passed("MEWI-MA-4", 1.7),
      passed("MEWI-MA-8"),
    ];
    // Rest: (12 · 2,0 + 9 · 1,7) / 21 = 39,3 / 21 = 1,8714…; 0,25 · 1,3 + 0,75 · 1,8714… = 1,7285…, cut to 1,72.
    expect(overallGrade(mew2026, transcript, "standard").grade).toBe(1.72);
  });

  it("PO 2019: both profiles' plans pass, chosen by the start of the second semester, under the programme's own general part", () => {
    for (const track of ["profil1", "profil2"])
      expect(planCheck(mew2019, modelPlanCodes(mew2019, track).map(planned), [], track).ok, track).toBe(true);
    expect(mew2019.trackChoiceStudySemester).toBe(2);
    expect(studyRulesOf("ma-medienwissenschaft-po2019")?.trackChoice?.studySemester).toBe(2);
    expect(examProcedureOf("ma-medienwissenschaft-po2019")?.retake).toMatchObject({
      maxAttempts: 3,
      withinSemesters: [2, 2],
    });
    // 0,25 · 2,0 + 0,75 · 1,3 = 1,475, cut to 1,47.
    expect(
      overallGrade(mew2019, [passed("MEW-M9", 2.0), passed("MEW-M1", 1.3), passed("MEW-M8")], "profil2").grade,
    ).toBe(1.47);
  });

  it("PO 2019: finds the handbook's generic codes under the catalog's prefix", () => {
    expect(catalogModuleInText(mew2019, "M5-II Öffentlichkeit und Verantwortung I")?.code).toBe("MEW-M5-II");
    expect(catalogModuleInText(mew2019, "Lehrforschungsprojekt (M4)")?.code).toBe("MEW-M4");
  });

  it("PO 2019: a Roman numeral the handbook doesn't print makes no code, not even its front part", () => {
    expect(moduleCodeInText("MEW-M5-II Öffentlichkeit")).toBe("MEW-M5-II");
    expect(moduleCodeInText("MEW-M5-III Notizen")).toBeNull();
    expect(moduleCodeInText("MEW-M1-I")).toBeNull();
    expect(moduleCodeInText("MEW-M5 Medienpraxis")).toBeNull();
    expect(isModuleCode("MEW-M6")).toBe(false);
    expect(isModuleCode("MEW-M7-II")).toBe(true);
    expect(isModuleCode("MEW-M5-III")).toBe(false);
    expect(isModuleCode("MEW-M1-I")).toBe(false);
  });

  it("offers PO 2019 next to PO 2026 to those who began before WS 2026/27, until its deadline", () => {
    const family = familyOf("ma-medienwissenschaft-po2026");
    if (!family) throw new Error("no family");
    expect(poChoices(family, "WS 2025/26", "2026-12-12").map((p) => p.id)).toEqual([
      "ma-medienwissenschaft-po2026",
      "ma-medienwissenschaft-po2019",
    ]);
    expect(poChoices(family, "WS 2026/27", "2026-12-12").map((p) => p.id)).toEqual(["ma-medienwissenschaft-po2026"]);
    expect(poChoices(family, "WS 2025/26", "2030-10-01").map((p) => p.id)).toEqual(["ma-medienwissenschaft-po2026"]);
  });
});
