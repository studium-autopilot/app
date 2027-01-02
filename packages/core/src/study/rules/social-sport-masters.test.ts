/**
 * The masters in Soziologie, Demokratie und Regieren, Sportmanagement and Sportwissenschaft (both POs) and the B.Sc. Biologie PO
 * 2012 with invented students: a complete plan passes, a typical mistake fails, a transcript gives the Gesamtnote worked out by hand,
 * and each ordinance's withdrawal days, deadlines and PO by study start.
 */
import { describe, expect, it } from "vitest";
import bioJson from "../../../data/catalogs/bsc-biologie-po2012.json";
import madreJson from "../../../data/catalogs/ma-demokratie-und-regieren-in-der-eu-po2024.json";
import divJson from "../../../data/catalogs/ma-soziologie-diversitaet-und-gesellschaft-po2020.json";
import sesfJson from "../../../data/catalogs/ma-soziologie-empirische-sozialforschung-po2018.json";
import sm18Json from "../../../data/catalogs/msc-sportmanagement-po2018.json";
import sm26Json from "../../../data/catalogs/msc-sportmanagement-po2026.json";
import sw18Json from "../../../data/catalogs/msc-sportwissenschaft-po2018.json";
import sw26Json from "../../../data/catalogs/msc-sportwissenschaft-po2026.json";
import { defaultPo, familyOf, poChoices } from "../catalog/poChoice";
import { withdrawalDeadline } from "../regulations/examDates";
import { examProcedureOf, studyRulesOf } from "../regulations/registry";
import { areaCheck } from "./areas";
import { completePlan, outOfTerm, transcript, unmet, withAdditional } from "./completePlans";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import type { ProgrammeCatalog } from "./types";

const load = (json: unknown) => json as ProgrammeCatalog;
const grade = (catalog: ProgrammeCatalog, states: ReturnType<typeof transcript>, track = "standard") =>
  overallGrade(catalog, states, track).grade;
/** The last days to withdraw from a written and an oral exam on Thursday 11.02.2027. */
const withdrawalDays = (id: string) => {
  const procedure = examProcedureOf(id);
  return procedure && (["written", "oral"] as const).map((kind) => withdrawalDeadline(procedure, "2027-02-11", kind));
};
const bio = load(bioJson);
const madre = load(madreJson);
const div = load(divJson);
const sesf = load(sesfJson);
const sm18 = load(sm18Json);
const sm26 = load(sm26Json);
const sw18 = load(sw18Json);
const sw26 = load(sw26Json);
const TODAY = "2027-01-02";

describe("every model plan", () => {
  it("begins no module in a term it isn't offered in", () => {
    for (const catalog of [bio, madre, div, sesf, sm18, sm26, sw18, sw26])
      expect(outOfTerm(catalog), catalog.id).toEqual([]);
  });
});

describe("M.A. Soziologie", () => {
  it("takes one Forschungsschwerpunkt in empirische Sozialforschung, and both modules of Diversität und Gesellschaft", () => {
    expect(unmet(sesf, completePlan(sesf, "standard", "So-M4.2"))).toEqual([]);
    expect(unmet(sesf, completePlan(sesf, "standard", "So-M4.1", "So-M4.3"))).toEqual([["focus", "over"]]);
    expect(unmet(div, completePlan(div, "standard"))).toEqual([]);
    expect(unmet(div, withAdditional(completePlan(div, "standard"), "SD-M4.2"))).toEqual([["compulsory", "under"]]);
  });

  it("weighs the Prüfungsmodul 25 % and leaves the module of other Fächer out", () => {
    const marks = (prefix: string, last: string) =>
      transcript(
        [`${prefix}-M1`, 1.3],
        [`${prefix}-M2`, 2.0],
        [`${prefix}-M3`, 1.7],
        [`${prefix}-M4.1`, 2.3],
        [`${prefix}-${prefix === "SD" ? "M4.2" : "M5.1"}`, 1.0],
        [`${prefix}-${last}`, 1.3],
        [`${prefix}-M6`],
        [`${prefix}-M7`, 1.7],
      );
    // 0,25 · 1,7 + 0,75 · (9 · 1,3 + 18 · 2,0 + 24 · 1,7 + 12 · 2,3 + 6 · 1,0 + 12 · 1,3) / 81 = 0,425 + 0,75 · 1,7 = 1,7 exactly.
    expect(grade(div, marks("SD", "M5"))).toBe(1.7);
    expect(grade(sesf, marks("So", "M5.2"))).toBe(1.7);
  });
});

describe("M.A. Demokratie und Regieren", () => {
  it("takes two modules of one Schwerpunkt and 18 CP of Ergänzungsmodule", () => {
    expect(unmet(madre, completePlan(madre, "standard", "MADRE-M5", "MADRE-M7", "MADRE-M11", "MADRE-M12"))).toEqual([]);
    const areas = (...chosen: string[]) => areaCheck(madre, completePlan(madre, "standard", ...chosen), "standard")?.ok;
    expect(areas("MADRE-M5", "MADRE-M7")).toBe(true);
    expect(areas("MADRE-M5", "MADRE-M8")).toBe(false);
    expect(unmet(madre, completePlan(madre, "standard", "MADRE-M5", "MADRE-M7", "MADRE-M11"))).toEqual([
      ["supplementary", "under"],
    ]);
  });

  it("weighs the Abschlussmodul 30 %", () => {
    const states = transcript(
      ["MADRE-M1", 1.7],
      ["MADRE-M2", 2.0],
      ["MADRE-M3", 1.3],
      ["MADRE-M4", 2.3],
      ["MADRE-M5", 1.0],
      ["MADRE-M6", 2.7],
      ["MADRE-M11", 2.0],
      ["MADRE-M14"],
      ["MADRE-M18", 1.3],
    );
    // 0,3 · 1,3 + 0,7 · (12 · 11,0 + 9 · 2,0) / 81 = 0,39 + 0,7 · 150 / 81 = 1,6862…
    expect(grade(madre, states)).toBe(1.68);
    expect(studyRulesOf(madre.id)?.allExamsBy?.studySemester).toBe(8);
  });
});

describe("the sport masters", () => {
  it("fill the Grundlagen by the Bachelor the student brings", () => {
    for (const catalog of [sm18, sm26]) {
      const plan = completePlan(catalog, "sportBachelor", "B330A", "B452");
      expect(unmet(catalog, plan, "sportBachelor"), catalog.id).toEqual([]);
      expect(unmet(catalog, completePlan(catalog, "sportBachelor", "B330A"), "sportBachelor")).toEqual([
        ["basics", "under"],
      ]);
      expect(unmet(catalog, completePlan(catalog, "economicsBachelor"), "economicsBachelor")).toEqual([]);
    }
    for (const catalog of [sw18, sw26]) {
      expect(unmet(catalog, completePlan(catalog, "standard")), catalog.id).toEqual([]);
      const plan = withAdditional(completePlan(catalog, "standard"), "SPW-MSW-9");
      expect(unmet(catalog, plan), catalog.id).toEqual([["compulsory", "under"]]);
    }
  });

  it("weigh the Masterarbeit 25 % under both POs", () => {
    const management = transcript(
      ["SPW-MS-1", 2.0],
      ["SPW-MS-2", 1.7],
      ["SPW-MSM-4", 2.3],
      ["B330A", 1.0],
      ["B452", 3.0],
      ["SPW-MSM-10", 1.3],
    );
    // 0,25 · 1,3 + 0,75 · (15 · 2,0 + 9 · 4,0 + 6 · 4,0) / 45 = 0,325 + 1,5 = 1,825.
    for (const catalog of [sm18, sm26]) expect(grade(catalog, management, "sportBachelor"), catalog.id).toBe(1.82);
    const science = transcript(["SPW-MS-1", 2.0], ["SPW-MS-2", 1.7], ["SPW-MSW-9", 2.3], ["SPW-MSW-10", 1.3]);
    // 0,325 + 0,75 · (15 · 2,0 + 9 · 1,7 + 12 · 2,3) / 36 = 0,325 + 1,51875 = 1,84375.
    for (const catalog of [sw18, sw26]) expect(grade(catalog, science), catalog.id).toBe(1.84);
  });

  it("keep an earlier start on the PO 2018 until 31.03.2029, whose economics modules follow their own programme", () => {
    for (const slug of ["msc-sportmanagement", "msc-sportwissenschaft"]) {
      const family = familyOf(`${slug}-po2026`);
      expect(family && defaultPo(family, "WS 2025/26", TODAY)).toBe(`${slug}-po2018`);
      expect(family && defaultPo(family, "WS 2025/26", "2029-04-01")).toBe(`${slug}-po2026`);
      expect(family && poChoices(family, "WS 2026/27", TODAY).map((p) => p.id)).toEqual([`${slug}-po2026`]);
    }
    const imported = studyRulesOf(sm18.id)?.importedExams;
    const electives = sm18.modules.map((m) => m.code).filter((code) => !code.startsWith("SPW-"));
    expect([...(imported?.modules ?? [])].sort()).toEqual(electives.sort());
  });
});

describe("B.Sc. Biologie PO 2012", () => {
  const focus = ["Bio3309", "Bio3315", "Bio3321"];

  it("takes 36 CP of Schwerpunktmodule, up to 12 of them extern", () => {
    const check = (...chosen: string[]) => planCheck(bio, completePlan(bio, "standard", ...chosen), [], "standard");
    expect(check(...focus).ok).toBe(true);
    expect(check(...focus.slice(1), "Bio3500").ok).toBe(true);
    expect(check(...focus.slice(1)).sums.map((sum) => sum.ok)).toEqual([false]);
    expect(unmet(bio, completePlan(bio, "standard", "Bio3309", "Bio3500"))).toEqual([["focusModules", "under"]]);
  });

  it("counts Mathematik, Physik, Chemie and Biochemie half and the third year twice (BT § 12)", () => {
    const states = transcript(
      ["Bio101", 1.7],
      ["Bio121", 2.3],
      ["Bio104", 2.0],
      ["Bio122", 1.3],
      ["Bio111", 1.7],
      ["Bio126", 2.0],
      ["Bio115", 1.3],
      ["Bio125", 2.3],
      ["Bio127", 1.0],
      ["Bio128", 2.7],
      ["Bio116"],
      ["Bio106", 3.0],
      ["Bio107", 2.7],
      ["Bio123", 3.3],
      ["Bio124", 2.3],
      ["Bio3309", 1.3],
      ["Bio3315", 1.7],
      ["Bio3321", 1.0],
      ["Bio7000", 1.3],
      ["Bio8000", 1.0],
    );
    // (144,9 + 0,5 · 9 · 11,3 + 2 · 12 · 6,3) / (78 + 0,5 · 36 + 2 · 60) = (144,9 + 50,85 + 151,2) / 216 = 1,6062…
    expect(grade(bio, states)).toBe(1.6);
  });

  it("is the version of a start before WS 2024/25, until 31.03.2028", () => {
    const family = familyOf(bio.id);
    expect(family && defaultPo(family, "WS 2023/24", TODAY)).toBe(bio.id);
    expect(family && defaultPo(family, "WS 2024/25", TODAY)).toBe("bsc-biologie-po2024");
    expect(family && defaultPo(family, "WS 2023/24", "2028-04-01")).toBe("bsc-biologie-po2024");
  });
});

describe("withdrawing", () => {
  it("is possible until the day before a written exam, and three or six working days before an oral one", () => {
    for (const { id } of [bio, sm18, sw18]) expect(withdrawalDays(id), id).toEqual(["2027-02-10", "2027-02-08"]);
    for (const { id } of [madre, div, sesf, sm26, sw26])
      expect(withdrawalDays(id), id).toEqual(["2027-02-10", "2027-02-03"]);
  });
});
