/**
 * The catalogs of B.Sc. International Economics (standard, Double and Triple Degree) and B.Sc. International Business
 * Administration with invented students: a complete plan passes, a typical mistake fails, and a small transcript gives the
 * Gesamtnote worked out by hand.
 */
import { describe, expect, it } from "vitest";
import ieJson from "../../../data/catalogs/bsc-ie-po2023.json";
import ibaJson from "../../../data/catalogs/bsc-iba-po2023.json";
import type { ModuleState } from "../plan/status";
import { calendar, profile } from "../testFixtures";
import { areaCheck } from "./areas";
import { ectsSummary, type OwnCourse } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import type { ProgrammeCatalog } from "./types";

const ie = ieJson as unknown as ProgrammeCatalog;
const iba = ibaJson as unknown as ProgrammeCatalog;

const planned = (code: string, overrides: Partial<ModuleState> = {}): ModuleState => ({
  code,
  status: "planned",
  ...overrides,
});
const passed = (code: string, grade?: number): ModuleState => ({
  code,
  status: "passed",
  ...(grade !== undefined ? { grade } : {}),
});
const course = (id: string, block: string, ects: number, grade?: number): OwnCourse => ({
  id,
  title: `Kurs ${id}`,
  ects,
  passed: true,
  block,
  ...(grade !== undefined ? { grade } : {}),
});
const failing = (check: ReturnType<typeof planCheck>) =>
  check.blocks.filter((b) => b.state !== "ok").map((b) => b.block);

describe("B.Sc. International Economics, standard", () => {
  const compulsory = ["B110", "S100", "S110", "E101", "S111", "B200", "E130", "E170", "S220", "E230", "B180", "E210"];
  // International Economics 21, Economic Policy 18, Elective Studies 18: 57 ECTS, two VWL areas.
  const focus = ["E330", "E370", "E374", "E313", "E314", "E315", "E381", "B3X1", "B3X2"];
  const states = [...compulsory, "SQ100", ...focus, "BA300"].map((code) => planned(code));
  const languages = [course("ip1", "internationalProfile", 15), course("ip2", "internationalProfile", 15)];

  it("passes a complete plan with 30 ECTS International Profile and 57 in the Schwerpunkte", () => {
    const check = planCheck(ie, states, languages, "standard");
    expect(failing(check)).toEqual([]);
    expect(check.sums).toEqual([{ blocks: ["internationalProfile", "focus"], ects: 87, min: 87, max: 87, ok: true }]);
    expect(check.ok).toBe(true);
    const areas = areaCheck(ie, states, "standard");
    expect(areas?.used.map((t) => [t.area.id, t.ects])).toEqual([
      ["economicPolicy", 18],
      ["internationalEconomics", 21],
      ["electiveStudies", 18],
    ]);
    expect(areas?.ok).toBe(true);
  });

  it("fails with 15 ECTS International Profile when the Schwerpunkte don't take the other 15", () => {
    const check = planCheck(ie, states, [languages[0] as OwnCourse], "standard");
    expect(failing(check)).toEqual([]);
    expect(check.sums[0]).toMatchObject({ ects: 72, ok: false });
    expect(check.ok).toBe(false);
  });

  it("fails an area under 15 ECTS", () => {
    const short = states.filter((s) => s.code !== "E315");
    const check = areaCheck(ie, short, "standard");
    expect(check?.used.find((t) => t.area.id === "economicPolicy")).toMatchObject({ ects: 12, state: "outOfRange" });
    expect(check?.ok).toBe(false);
  });

  it("weights Schwerpunkte and thesis 66 %, the rest with the International Profile 34 %, and leaves SQ100 out", () => {
    const transcript = [
      passed("B110", 2.0),
      passed("E330", 1.7),
      passed("E370", 2.3),
      passed("BA300", 1.3),
      passed("SQ100"),
    ];
    // Schwerpunkte and thesis: (9 · 1,7 + 6 · 2,3 + 12 · 1,3) / 27 = 44,7 / 27 = 1,6555…
    // Rest: (6 · 2,0 + 6 · 1,0) / 12 = 1,5. Gesamtnote 0,66 · 1,6555… + 0,34 · 1,5 = 1,6026…, cut to 1,60.
    expect(overallGrade(ie, transcript, "standard", [course("ip", "internationalProfile", 6, 1.0)]).grade).toBe(1.6);
  });
});

describe("B.Sc. International Economics, Double and Triple Degree", () => {
  const ddCompulsory = ["B110", "S100", "S110", "E101", "S111", "B200", "E130", "E170", "S220", "E230", "E210"];
  const electives = ["E313", "E315", "E320", "E325", "E381"];

  it("passes a complete Double Degree plan and counts only listed modules in Elective Studies", () => {
    const states = [...ddCompulsory, ...electives].map((code) => planned(code));
    const courses = [course("ip", "internationalProfile", 24), course("abroad", "abroad", 60)];
    const check = planCheck(ie, states, courses, "doubleDegree");
    expect(failing(check)).toEqual([]);
    expect(check.ok).toBe(true);
    expect(areaCheck(ie, states, "doubleDegree")).toBeNull();

    const outsideList = states.map((s) => (s.code === "E381" ? planned("B3X1") : s));
    expect(
      planCheck(ie, outsideList, courses, "doubleDegree").blocks.find((b) => b.block === "electives"),
    ).toMatchObject({ ects: 24, state: "under" });
  });

  it("passes a complete Triple Degree plan and misses the second stay abroad", () => {
    const states = [...["S220", "E230", "E210"], ...electives].map((code) => planned(code));
    const courses = [
      course("a1", "abroad1", 60),
      course("ip", "internationalProfile", 12),
      course("a2", "abroad2", 60),
    ];
    expect(planCheck(ie, states, courses, "tripleDegree").ok).toBe(true);
    const missing = planCheck(ie, states, courses.slice(0, 2), "tripleDegree");
    expect(failing(missing)).toEqual(["abroad2"]);
  });

  it("takes the plain ECTS-weighted average, grades from abroad included", () => {
    const transcript = [passed("B110", 2.0), passed("E313", 1.0)];
    const courses = [course("ip", "internationalProfile", 6, 3.0), course("abroad", "abroad", 30, 1.7)];
    // (6 · 2,0 + 6 · 1,0 + 6 · 3,0 + 30 · 1,7) / 48 = 87 / 48 = 1,8125, cut to 1,81.
    expect(overallGrade(ie, transcript, "doubleDegree", courses).grade).toBe(1.81);
  });
});

describe("B.Sc. International Business Administration", () => {
  const compulsory = [
    "B110",
    "S100",
    "S110",
    "B180",
    "S111",
    "B200",
    "B130",
    "B250",
    "B220",
    "E101",
    "E170",
    "B240",
    "E130",
    "J200",
  ];
  // International Business 24, Marketing 21, Banking and Finance 24: 69 ECTS.
  const focus = ["B390", "B391", "B393", "B394", "B320", "B321", "B322", "B3X1", "B3X2", "B3X3", "B3X4"];
  // B320 counts in Data Science by default; the student puts it into Marketing.
  const states = [...compulsory, "SQ100", "E210", ...focus, "BA301"].map((code) =>
    planned(code, code === "B320" ? { countsIn: "marketing" } : {}),
  );
  const languages = [course("en", "language", 15), course("fr", "language", 15)];

  it("passes a complete plan", () => {
    const check = planCheck(iba, states, languages, "open");
    expect(failing(check)).toEqual([]);
    expect(check.ok).toBe(true);
    expect(areaCheck(iba, states, "open")?.ok).toBe(true);
  });

  it("needs International Business among the Schwerpunkte and one Profilbildung module", () => {
    // Financial Accounting 24 instead of International Business.
    const instead: Record<string, string> = { B390: "B350", B391: "B351", B393: "B381", B394: "B383" };
    const swapped = states.map((s) => ({ ...s, code: instead[s.code] ?? s.code }));
    const areas = areaCheck(iba, swapped, "open");
    expect(areas?.checks).toMatchObject({
      areaCount: true,
      range: true,
      total: true,
      tags: true,
      requiredAreas: false,
    });
    const twoProfiles = planCheck(iba, [...states, planned("S220")], languages, "open");
    expect(twoProfiles.blocks.find((b) => b.block === "profile")).toMatchObject({
      count: { planned: 2, required: 1 },
      state: "over",
    });
  });

  it("counts B180, not E101, in the Orientierungsprüfung", () => {
    const transcript = ["B110", "S110", "S100", "E101"].map((code) => passed(code, 2.0));
    const before = ectsSummary(
      { catalog: iba, calendar, profile: profile({ track: "standard" }), modules: transcript, courses: [] },
      "2027-03-01",
    );
    expect(before.orientation).toMatchObject({ ects: 18, met: false });
    const after = ectsSummary(
      {
        catalog: iba,
        calendar,
        profile: profile({ track: "standard" }),
        modules: [...transcript, passed("B180", 3.0)],
        courses: [],
      },
      "2027-03-01",
    );
    expect(after.orientation).toMatchObject({ ects: 24, met: true });
  });

  it("weights Schwerpunkte and thesis 66 %, Pflicht, Profilbildung and Sprache 34 %", () => {
    const transcript = [
      passed("B110", 2.0),
      passed("E210", 3.0),
      passed("B390", 1.7),
      passed("B320", 1.3),
      passed("BA301", 2.0),
    ];
    // Schwerpunkte and thesis: (6 · 1,7 + 9 · 1,3 + 12 · 2,0) / 27 = 45,9 / 27 = 1,7.
    // Rest: (6 · 2,0 + 6 · 3,0 + 6 · 1,0) / 18 = 2,0. Gesamtnote 0,66 · 1,7 + 0,34 · 2,0 = 1,802, cut to 1,80.
    expect(overallGrade(iba, transcript, "open", [course("en", "language", 6, 1.0)]).grade).toBe(1.8);
  });
});
