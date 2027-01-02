/**
 * B.A. Lateinamerikastudien, M.A. Cultures of the Global South and M.A. Romanische Sprachwissenschaft (PO 2022) with invented
 * students: a complete plan passes on every track, a typical mistake fails, and each Gesamtnote is worked out by hand.
 */
import { describe, expect, it } from "vitest";
import lamJson from "../../../data/catalogs/ba-lateinamerikastudien-po2022.json";
import cgsJson from "../../../data/catalogs/ma-cultures-of-the-global-south-po2022.json";
import rswJson from "../../../data/catalogs/ma-romanische-sprachwissenschaft-po2022.json";
import type { ModuleState } from "../plan/status";
import { profile, studyData } from "../testFixtures";
import { studyProgress } from "../view/progress";
import type { OwnCourse } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import type { ProgrammeCatalog } from "./types";

const lam = lamJson as unknown as ProgrammeCatalog;
const cgs = cgsJson as unknown as ProgrammeCatalog;
const rsw = rswJson as unknown as ProgrammeCatalog;

const planned = (codes: readonly string[]): ModuleState[] => codes.map((code) => ({ code, status: "planned" }));
/** Passed modules with their grades; `null` is an ungraded one. */
const passed = (grades: Readonly<Record<string, number | null>>): ModuleState[] =>
  Object.entries(grades).map(([code, grade]) => ({ code, status: "passed", ...(grade === null ? {} : { grade }) }));
const failing = (check: ReturnType<typeof planCheck>) =>
  check.blocks.filter((b) => b.state !== "ok").map((b) => b.block);
const total = (check: ReturnType<typeof planCheck>) => check.blocks.reduce((sum, b) => sum + b.ects, 0);
const own = (block: string, ects: number): OwnCourse => ({
  id: block,
  title: "Erfundener Kurs",
  ects,
  passed: true,
  block,
});

describe("B.A. Lateinamerikastudien", () => {
  const core = [
    "LA_BA_FWE",
    ...["L 1", "L 2", "L 3", "S 1", "S 2", "WPA 1", "WPA 2"].map((name) => `LA_BA_${name}`),
    ...["P 1", "P 2", "P 3"].flatMap((name) => [`LA_BA_${name}s`, `LA_BA_${name}p`]),
    "LA_BA_IPLW",
    "LA_BA_PRAX",
    "LA_BA_BA",
  ];
  const keySkills = own("keySkills", 9);

  it("passes with the Interdisziplinäre Studien as one module of 24 CP or two of 12, 180 CP", () => {
    for (const electives of [["LA_BA_WPg"], ["LA_BA_WPc", "LA_BA_WPe"], ["LA_BA_WPa", "LA_BA_WPb", "LA_BA_WPd"]]) {
      const check = planCheck(lam, planned([...core, ...electives]), [keySkills], "standard");
      expect(failing(check), electives.join()).toEqual([]);
      expect(total(check)).toBe(180);
    }
    expect(failing(planCheck(lam, planned([...core, "LA_BA_WPc"]), [keySkills], "standard"))).toEqual([
      "interdisciplinary",
    ]);
  });

  it("averages every graded module by CP with the Bachelorarbeit (BT § 11)", () => {
    const transcript = passed({
      LA_BA_FWE: null,
      "LA_BA_L 1": 2.0,
      "LA_BA_P 1s": 1.3,
      "LA_BA_WPA 1": 1.0,
      LA_BA_BA: 1.7,
    });
    // (9 · 2,0 + 6 · 1,3 + 12 · 1,0 + 15 · 1,7) / 42 = 63,3 / 42 = 1,5071…, cut to 1,5.
    expect(overallGrade(lam, transcript, "standard", [keySkills]).grade).toBe(1.5);
  });
});

describe("the semester abroad", () => {
  const abroad = (catalog: ProgrammeCatalog, track: string) =>
    studyProgress(studyData({ catalog, profile: profile({ track }) }), "2027-01-18").milestones.filter(
      (m) => m.kind === "studyAbroad",
    );

  it("is compulsory where the ordinance says so, and there is none with Digital Humanities", () => {
    expect(abroad(lam, "standard")).toMatchObject([{ studySemester: 5, compulsory: true }]);
    expect(abroad(cgs, "standard")).toMatchObject([{ studySemester: 3, compulsory: true }]);
    expect(abroad(rsw, "standard")).toMatchObject([{ studySemester: 3, compulsory: true }]);
    expect(abroad(rsw, "digitalHumanities")).toEqual([]);
  });
});

describe("M.A. Cultures of the Global South", () => {
  const first = ["CGS_MA-01", "CGS_MA-02a", "CGS_MA-02b", "CGS_MA-03a", "CGS_MA-04b", "CGS_MA-07"];

  it("passes in Tübingen and with the double degree in Niterói, whose modules take the Schwerpunkt's place", () => {
    const here = planCheck(cgs, planned([...first, "CGS_MA-05", "CGS_MA-06a", "CGS_MA-06d"]), [], "standard");
    expect(failing(here)).toEqual([]);
    expect(total(here)).toBe(120);
    const abroad = [...first, "CGS_MA-MCPS", "CGS_MA-ETC", "CGS_MA-STP"];
    expect(failing(planCheck(cgs, planned(abroad), [], "brazil"))).toEqual([]);
    expect(failing(planCheck(cgs, planned(abroad), [], "standard"))).toEqual(["specialisation"]);
  });

  it("weighs the Abschlussmodul 40 % and the other graded modules 60 % by CP (BT § 11)", () => {
    const transcript = passed({
      "CGS_MA-01": 2.0,
      "CGS_MA-02a": 1.7,
      "CGS_MA-02b": 1.0,
      "CGS_MA-03a": 2.3,
      "CGS_MA-04a": null,
      "CGS_MA-06a": 1.3,
      "CGS_MA-06b": 2.7,
      "CGS_MA-07": 1.3,
    });
    // 0,4 · 1,3 + 0,6 · (2,0 + 1,7 + 1,0 + 2,3 + 1,3 + 2,7) / 6 = 0,52 + 0,6 · 11 / 6 = 0,52 + 1,1 = 1,62.
    expect(overallGrade(cgs, transcript, "standard").grade).toBe(1.62);
  });
});

describe("M.A. Romanische Sprachwissenschaft", () => {
  const core = ["MHS", "DSWNS", "THS", "ANSN", "SKH", "SKN a", "MPP", "AB"].map((name) => `RSW_MA_${name}`);
  const digital = ["MA-DiHu-01", "MA-DiHu-02", "MA-DiHu-03"];

  it("passes with two Ergänzungsmodule, or with Digital Humanities in their place and the Praxismodul's", () => {
    const check = planCheck(rsw, planned([...core, "RSW_MA_EM1", "RSW_MA_EM4"]), [], "standard");
    expect(failing(check)).toEqual([]);
    expect(total(check)).toBe(120);
    const withoutPractice = core.filter((code) => code !== "RSW_MA_MPP");
    const line = planCheck(rsw, planned([...withoutPractice, ...digital]), [], "digitalHumanities");
    expect(failing(line)).toEqual([]);
    expect(total(line)).toBe(120);
    expect(failing(planCheck(rsw, planned([...core, "RSW_MA_EM1"]), [], "standard"))).toEqual(["electives"]);
  });

  it("weighs the Abschlussmodul 40 %, and Digital Humanities 20 % in the ratio 3 : 3 : 4 (BT § 13)", () => {
    const graded = { RSW_MA_MHS: 2.0, RSW_MA_VHS: 1.7, RSW_MA_SKH: 1.3, RSW_MA_AB: 1.0 };
    // The subject's mean: (12 · 2,0 + 9 · 1,7 + 6 · 1,3) / 27 = 47,1 / 27 = 1,7444…
    // 0,4 · 1,0 + 0,6 · 1,7444… = 1,4466…, cut to 1,44.
    expect(overallGrade(rsw, passed(graded), "standard").grade).toBe(1.44);
    const line = passed({ ...graded, "MA-DiHu-01": 2.0, "MA-DiHu-02": 1.3, "MA-DiHu-03": 1.7 });
    // 0,4 · 1,0 + 0,4 · 1,7444… + 0,06 · 2,0 + 0,06 · 1,3 + 0,08 · 1,7 = 0,4 + 0,6977… + 0,334 = 1,4317…, cut to 1,43.
    expect(overallGrade(rsw, line, "digitalHumanities").grade).toBe(1.43);
  });
});
