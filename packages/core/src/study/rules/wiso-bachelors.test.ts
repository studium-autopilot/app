/**
 * The Institut für Erziehungswissenschaft's Bachelors with invented students: B.A. Erziehungswissenschaft und Soziale
 * Arbeit/Erwachsenenbildung (PO 2018, both Studienschwerpunkte) and B.A. Soziale Arbeit und Weiterbildung (PO 2026, both
 * Profilbereiche). A complete plan passes, a typical mistake fails, the Gesamtnote is worked out by hand from the module weights
 * the ordinances give (not ECTS), and the Orientierungsprüfung counts Module 1 and 2.
 */
import { describe, expect, it } from "vitest";
import ewJson from "../../../data/catalogs/ba-erziehungswissenschaft-po2018.json";
import sawJson from "../../../data/catalogs/ba-soziale-arbeit-und-weiterbildung-po2026.json";
import { defaultPo, familyOf, poChoices } from "../catalog/poChoice";
import type { ModuleState } from "../plan/status";
import { examProcedureOf } from "../regulations/registry";
import { calendar, profile } from "../testFixtures";
import { ectsSummary } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import type { ProgrammeCatalog } from "./types";

const ew = ewJson as unknown as ProgrammeCatalog;
const saw = sawJson as unknown as ProgrammeCatalog;

const planned = (code: string): ModuleState => ({ code, status: "planned" });
const passed = (code: string, grade?: number): ModuleState => ({
  code,
  status: "passed",
  ...(grade !== undefined ? { grade } : {}),
});
const failing = (check: ReturnType<typeof planCheck>) =>
  check.blocks.filter((b) => b.state !== "ok").map((b) => b.block);

describe("B.A. Erziehungswissenschaft und Soziale Arbeit/Erwachsenenbildung, PO 2018", () => {
  const common = [
    "EWSA-1",
    "EWSA-2",
    "EWSA-3",
    "EWSA-4",
    "EWSA-5",
    "EWSA-6",
    "EWSA-9",
    "EWSA-10",
    "EWSA-11",
    "EWSA-12",
    "EWSA-13",
    "EWSA-15",
  ];
  const socialWork = [...common, "EWSA-7a", "EWSA-8.Ia", "EWSA-8.IIa", "EWSA-14.5"].map(planned);
  const adultEducation = [...common, "EWSA-7b", "EWSA-8.Ib", "EWSA-8.IIb", "EWSA-14.1"].map(planned);

  it("passes a complete plan in either Studienschwerpunkt, and the open choice counts as Sozialpädagogik", () => {
    expect(failing(planCheck(ew, socialWork, [], "socialWork"))).toEqual([]);
    expect(planCheck(ew, socialWork, [], "socialWork").ok).toBe(true);
    expect(planCheck(ew, adultEducation, [], "adultEducation").ok).toBe(true);
    expect(planCheck(ew, socialWork, [], "open").ok).toBe(true);
  });

  it("fails a plan with two Wahlbereich modules", () => {
    const check = planCheck(ew, [...socialWork, planned("EWSA-14.7")], [], "socialWork");
    expect(failing(check)).toEqual(["modul14"]);
    expect(check.blocks.find((b) => b.block === "modul14")).toMatchObject({
      count: { planned: 2, required: 1 },
      state: "over",
    });
    expect(check.ok).toBe(false);
  });

  it("weights Module 2 to 10 twice, the thesis five times and 12 to 14 once, divided by 28", () => {
    const grades: [string, number][] = [
      ["EWSA-2", 2.0],
      ["EWSA-3", 1.7],
      ["EWSA-4", 2.3],
      ["EWSA-5", 1.3],
      ["EWSA-6", 2.0],
      ["EWSA-7a", 1.7],
      ["EWSA-8.Ia", 2.7],
      ["EWSA-8.IIa", 2.0],
      ["EWSA-9", 1.0],
      ["EWSA-10", 2.3],
      ["EWSA-11", 1.7],
      ["EWSA-12", 3.0],
      ["EWSA-13", 2.7],
      ["EWSA-14.5", 1.3],
    ];
    const transcript = [passed("EWSA-1"), ...grades.map(([code, grade]) => passed(code, grade)), passed("EWSA-15")];
    // 2 · (2,0 + 1,7 + 2,3 + 1,3 + 2,0 + 1,7 + 2,7 + 2,0 + 1,0 + 2,3) = 38,0; 5 · 1,7 = 8,5; 3,0 + 2,7 + 1,3 = 7,0.
    // (38,0 + 8,5 + 7,0) / 28 = 53,5 / 28 = 1,9107…, cut to 1,91.
    expect(overallGrade(ew, transcript, "socialWork").grade).toBe(1.91);
  });

  it("counts a provisional grade over the weights there are, and only the chosen Studienschwerpunkt's modules", () => {
    const transcript = [
      passed("EWSA-2", 2.3),
      passed("EWSA-3", 1.0),
      passed("EWSA-4", 2.7),
      passed("EWSA-11", 1.7),
      passed("EWSA-12", 3.0),
      passed("EWSA-7b", 1.0),
    ];
    // (2 · 2,3 + 2 · 1,0 + 2 · 2,7 + 5 · 1,7 + 1 · 3,0) / 12 = 23,5 / 12 = 1,9583…, cut to 1,95; 7b belongs to Erwachsenenbildung.
    expect(overallGrade(ew, transcript, "socialWork").grade).toBe(1.95);
  });

  it("passes the Orientierungsprüfung with Module 1 and 2 (21 ECTS) by the end of the 3rd semester", () => {
    const data = (modules: ModuleState[]) => ({
      catalog: ew,
      calendar,
      profile: profile({ track: "socialWork" }),
      modules,
      courses: [],
    });
    const before = ectsSummary(data([passed("EWSA-1"), passed("EWSA-3", 2.0), passed("EWSA-4", 2.0)]), "2027-03-01");
    expect(before.orientation).toMatchObject({ ects: 9, required: 21, met: false });
    const after = ectsSummary(data([passed("EWSA-1"), passed("EWSA-2", 3.0)]), "2027-03-01");
    expect(after.orientation).toMatchObject({ ects: 21, met: true });
  });

  it("follows its own general part: seven working days to withdraw, retakes within two semesters, no grace weeks", () => {
    const procedure = examProcedureOf("ba-erziehungswissenschaft-po2018");
    expect(procedure?.id).toBe("ew-ba2012");
    expect(procedure?.withdrawal).toMatchObject({ writtenWorkingDays: 7, oralWorkingDays: 7, saturdayCounts: false });
    expect(procedure?.retake).toMatchObject({ maxAttempts: 3, withinSemesters: [2, 2], graceWeeks: null });
    expect(procedure?.reconsideration).toBeNull();
  });
});

describe("B.A. Soziale Arbeit und Weiterbildung, PO 2026", () => {
  const common = [
    "SAW-1",
    "SAW-2",
    "SAW-3",
    "SAW-4",
    "SAW-5",
    "SAW-6",
    "SAW-11",
    "SAW-12",
    "SAW-13",
    "SAW-14",
    "SAW-15",
    "SAW-16",
  ];
  const socialWork = [...common, "SAW-7a", "SAW-8a", "SAW-9a", "SAW-10a"].map(planned);
  const adultEducation = [...common, "SAW-7b", "SAW-8b", "SAW-9b.1", "SAW-9b.2", "SAW-10b"].map(planned);

  it("passes a complete plan in either Profilbereich", () => {
    expect(failing(planCheck(saw, socialWork, [], "socialWork"))).toEqual([]);
    expect(planCheck(saw, socialWork, [], "socialWork").ok).toBe(true);
    expect(failing(planCheck(saw, adultEducation, [], "adultEducation"))).toEqual([]);
    expect(planCheck(saw, adultEducation, [], "adultEducation").ok).toBe(true);
  });

  it("doesn't count the Sozialpädagogik placement in Erwachsenenbildung", () => {
    const data = {
      catalog: saw,
      calendar,
      profile: profile({ track: "adultEducation" }),
      modules: [passed("SAW-10a", 1.7)],
      courses: [],
    };
    const summary = ectsSummary(data, "2028-03-01");
    expect(summary.blocks.find((b) => b.block === "modul10b")).toMatchObject({ earned: 0, min: 33 });
    expect(summary.earned).toBe(0);
  });

  it("divides by 26 in Sozialpädagogik and by 28 in Erwachsenenbildung, where Modul 9 is two modules", () => {
    const transcript = [
      passed("SAW-1"),
      passed("SAW-2", 2.0),
      passed("SAW-9b.1", 1.3),
      passed("SAW-9b.2", 2.3),
      passed("SAW-13", 1.7),
      passed("SAW-14"),
      passed("SAW-15", 3.0),
    ];
    // (2 · 2,0 + 2 · 1,3 + 2 · 2,3 + 5 · 1,7 + 1 · 3,0) / 12 = 22,7 / 12 = 1,8916…, cut to 1,89.
    expect(overallGrade(saw, transcript, "adultEducation").grade).toBe(1.89);
    // Without 9b: (2 · 2,0 + 5 · 1,7 + 1 · 3,0) / 8 = 15,5 / 8 = 1,9375, cut to 1,93.
    expect(overallGrade(saw, transcript, "socialWork").grade).toBe(1.93);
    // A complete Sozialpädagogik transcript: 2 · (2,0 + 1,7 + 2,3 + 1,3 + 2,0 + 1,0 + 2,7 + 2,0 + 1,3) = 32,6; 5 · 2,0 = 10,0;
    // 2,3 + 3,0 + 1,7 = 7,0. (32,6 + 10,0 + 7,0) / 26 = 49,6 / 26 = 1,9076…, cut to 1,90.
    const full: [string, number][] = [
      ["SAW-2", 2.0],
      ["SAW-3", 1.7],
      ["SAW-4", 2.3],
      ["SAW-5", 1.3],
      ["SAW-6", 2.0],
      ["SAW-7a", 1.0],
      ["SAW-8a", 2.7],
      ["SAW-9a", 2.0],
      ["SAW-10a", 1.3],
      ["SAW-13", 2.0],
      ["SAW-11", 2.3],
      ["SAW-12", 3.0],
      ["SAW-15", 1.7],
    ];
    expect(
      overallGrade(
        saw,
        full.map(([code, grade]) => passed(code, grade)),
        "socialWork",
      ).grade,
    ).toBe(1.9);
  });

  it("has no Orientierungsprüfung and the BRPO's exam rules", () => {
    const summary = ectsSummary(
      { catalog: saw, calendar, profile: profile({ track: "socialWork" }), modules: [passed("SAW-1")], courses: [] },
      "2027-03-01",
    );
    expect(summary.orientation).toBeNull();
    expect(examProcedureOf("ba-soziale-arbeit-und-weiterbildung-po2026")?.id).toBe("brpo2021-uni");
  });
});

describe("one programme under two names", () => {
  it("joins PO 2018 to Soziale Arbeit und Weiterbildung, whose start decides the PO as for any programme", () => {
    const family = familyOf("ba-erziehungswissenschaft-po2018");
    expect(family?.family).toBe("ba-soziale-arbeit-und-weiterbildung");
    expect(family?.name).toBe("B.A. Soziale Arbeit und Weiterbildung");
    expect(family?.pos.map((po) => po.id)).toEqual([
      "ba-soziale-arbeit-und-weiterbildung-po2026",
      "ba-erziehungswissenschaft-po2018",
    ]);
    if (!family) return;
    expect(defaultPo(family, "WS 2023/24", "2026-12-12")).toBe("ba-erziehungswissenschaft-po2018");
    expect(poChoices(family, "WS 2023/24", "2026-12-12").map((po) => po.id)).toEqual([
      "ba-soziale-arbeit-und-weiterbildung-po2026",
      "ba-erziehungswissenschaft-po2018",
    ]);
    expect(defaultPo(family, "WS 2026/27", "2026-12-12")).toBe("ba-soziale-arbeit-und-weiterbildung-po2026");
    // After 31.03.2030 its students study under PO 2026.
    expect(poChoices(family, "WS 2023/24", "2030-04-01").map((po) => po.id)).toEqual([
      "ba-soziale-arbeit-und-weiterbildung-po2026",
    ]);
  });
});
