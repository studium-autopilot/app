/**
 * The catalogs of B.Sc. Hebammenwissenschaft (PO 2024 and PO 2020) and M.Sc. Hebammenwissenschaft und Frauengesundheit with
 * invented students: complete plans, the Gesamtnote worked out by hand, the modules due by the 3rd semester, the two plans of the
 * Master by start term, and who is under which Prüfungsordnung.
 */
import { describe, expect, it } from "vitest";
import { profileInCatalog } from "../catalog/lookup";
import { bundledCatalog, type ProgrammeId } from "../catalog/registry";
import { defaultPo, familyOf, poChoices } from "../catalog/poChoice";
import type { ModuleState } from "../plan/status";
import { examForm } from "../regulations/examDates";
import type { SemesterName } from "../semester/semesterName";
import { calendar, profile } from "../testFixtures";
import { catalogIssues } from "./check";
import { ectsSummary } from "./ects";
import { overallGrade } from "./grade";
import { plannedStudySemester } from "./track";

const passed = (code: string, grade?: number): ModuleState => ({
  code,
  status: "passed",
  ...(grade !== undefined ? { grade } : {}),
});
const complete = (id: ProgrammeId, track: string, codes: readonly string[]) =>
  ectsSummary(
    {
      catalog: bundledCatalog(id),
      calendar,
      profile: profile({ track }),
      modules: codes.map((c) => passed(c)),
      courses: [],
    },
    "2027-03-01",
  ).complete;
const codesOf = (id: ProgrammeId) => bundledCatalog(id).modules.map((m) => m.code);

const PO2024 = "bsc-hebammenwissenschaft-po2024";
const PO2020 = "bsc-hebammenwissenschaft-po2020";
const MASTER = "msc-hebammenwissenschaft-und-frauengesundheit-po2022";

it("are consistent catalogs", () => {
  for (const id of [PO2024, PO2020, MASTER]) expect(catalogIssues(bundledCatalog(id)), id).toEqual([]);
});

describe("B.Sc. Hebammenwissenschaft", () => {
  it("is complete with every module, under PO 2020 with one of the four electives 6.2", () => {
    expect(complete(PO2024, "standard", codesOf(PO2024))).toBe(true);
    for (const missing of ["HEB-4.3", "HEB-7.1", "HEB-7.3"])
      expect(
        complete(
          PO2024,
          "standard",
          codesOf(PO2024).filter((code) => code !== missing),
        ),
        missing,
      ).toBe(false);
    const fixed = codesOf(PO2020).filter((code) => !code.startsWith("HEB20-6.2."));
    expect(complete(PO2020, "standard", [...fixed, "HEB20-6.2.4"])).toBe(true);
    expect(complete(PO2020, "standard", fixed)).toBe(false);
  });

  it("counts the thesis and the modules of the state exam twice and cuts after one decimal", () => {
    // (6 · 3,3 + 2 · 6 · 2,0 + 2 · 15 · 1,0) / (6 + 12 + 30) = 73,8 / 48 = 1,5375, cut to 1,5 (each once: 1,47, cut to 1,4).
    const grade = (id: ProgrammeId, transcript: readonly ModuleState[]) =>
      overallGrade(bundledCatalog(id), transcript, "standard", []).grade;
    expect(grade(PO2024, [passed("HEB-1.2", 3.3), passed("HEB-6.1", 2.0), passed("HEB-7.3", 1.0)])).toBe(1.5);
    expect(grade(PO2020, [passed("HEB20-1.3", 3.3), passed("HEB20-6.1", 2.0), passed("HEB20-7.2", 1.0)])).toBe(1.5);
  });

  it("has modules due by the 3rd semester, which are no Orientierungsprüfung", () => {
    const rule = (id: ProgrammeId) => bundledCatalog(id).rules.standard?.orientation;
    expect(rule(PO2024)).toEqual({
      kind: "moduleDeadline",
      modules: ["HEB-1.2", "HEB-1.3", "HEB-2.3"],
      requiredEcts: 24,
      deadlineStudySemester: 3,
    });
    expect(rule(PO2020)?.modules).toEqual(["HEB20-1.2", "HEB20-1.3"]);
  });

  it("names no day to withdraw where a practical part or the state exam has its own rule, and says which", () => {
    for (const id of [PO2024, PO2020])
      for (const { code, assessment } of bundledCatalog(id).modules) {
        if (!/praktische Prüfung|Staatliche Prüfung/i.test(assessment)) continue;
        expect(examForm(assessment), code).toBe("other");
        expect(assessment, code).toMatch(/Tage vorher|Werktage vorher|keine Abmeldung ohne wichtigen Grund/);
      }
  });

  it("is PO 2024 for every start, and PO 2020 only by choice and until 30.09.2028", () => {
    const family = familyOf(PO2024);
    if (!family) throw new Error("no family");
    expect(defaultPo(family, "WS 2024/25", "2027-01-02")).toBe(PO2024);
    expect(defaultPo(family, "WS 2023/24", "2027-01-02")).toBe(PO2024);
    expect(poChoices(family, "WS 2024/25", "2027-01-02").map((po) => po.id)).toEqual([PO2024]);
    expect(poChoices(family, "WS 2023/24", "2028-09-30").map((po) => po.id)).toEqual([PO2024, PO2020]);
    expect(poChoices(family, "WS 2023/24", "2028-10-01").map((po) => po.id)).toEqual([PO2024]);
  });
});

describe("M.Sc. Hebammenwissenschaft und Frauengesundheit", () => {
  const all = codesOf(MASTER).filter((code) => code !== "HWFG-H2b");

  it.each(["winter", "sommer"])("is complete without the voluntary H2b, start term %s", (track) => {
    expect(complete(MASTER, track, all)).toBe(true);
    expect(
      complete(
        MASTER,
        track,
        all.filter((code) => code !== "HWFG-H3"),
      ),
    ).toBe(false);
  });

  it("has the plan of the study start's term without a choice, and is open only while the start is missing", () => {
    const catalog = bundledCatalog(MASTER);
    const trackOf = (studyStart: SemesterName | null) =>
      profileInCatalog(catalog, { ...profile({ track: "open" }), studyStart }).track;
    expect([trackOf("SS 2026"), trackOf("WS 2026/27"), trackOf(null)]).toEqual(["sommer", "winter", "open"]);
    const h3 = catalog.modules.find((m) => m.code === "HWFG-H3");
    if (!h3) throw new Error("no H3");
    expect(["sommer", "winter"].map((track) => plannedStudySemester(catalog, h3, track))).toEqual([1, 2]);
  });

  it("plans each module in a term it is offered in, for both start terms", () => {
    const { modules, rules } = bundledCatalog(MASTER);
    for (const [track, first, second] of [
      ["winter", "winter", "summer"],
      ["sommer", "summer", "winter"],
    ] as const)
      for (const entry of rules[track]?.modelPlan ?? []) {
        if (entry.kind !== "module" || entry.code === "HWFG-FG2") continue;
        const term = entry.studySemester % 2 ? first : second;
        expect(modules.find((m) => m.code === entry.code)?.offered, `${track} ${entry.code}`).toContain(term);
      }
  });

  it("weights every graded module by its CP and cuts after one decimal", () => {
    const transcript = [passed("HWFG-M1", 1.0), passed("HWFG-H3", 2.0), passed("HWFG-F2", 1.3)];
    // (3 · 1,0 + 9 · 2,0 + 24 · 1,3) / 36 = 52,2 / 36 = 1,45, cut to 1,4.
    expect(overallGrade(bundledCatalog(MASTER), transcript, "winter", []).grade).toBe(1.4);
  });
});
