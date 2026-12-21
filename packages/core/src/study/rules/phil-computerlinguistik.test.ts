/**
 * B.A. and M.A. Computerlinguistik with invented students: a complete plan passes, a typical mistake fails, the B.A.'s
 * Orientierungsprüfung, a small transcript gives the Gesamtnote worked out by hand, and the programmes' own general parts.
 */
import { describe, expect, it } from "vitest";
import baJson from "../../../data/catalogs/ba-computerlinguistik-po2014.json";
import maJson from "../../../data/catalogs/ma-computerlinguistik-po2013.json";
import type { ModuleState } from "../plan/status";
import { examProcedureOf, studyRulesOf } from "../regulations/registry";
import { calendar, profile } from "../testFixtures";
import { ectsSummary } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import type { ProgrammeCatalog } from "./types";

const ba = baJson as unknown as ProgrammeCatalog;
const ma = maJson as unknown as ProgrammeCatalog;

const planned = (code: string): ModuleState => ({ code, status: "planned" });
const passed = (code: string, grade?: number): ModuleState => ({
  code,
  status: "passed",
  ...(grade !== undefined ? { grade } : {}),
});
const failing = (check: ReturnType<typeof planCheck>) =>
  check.blocks.filter((b) => b.state !== "ok").map((b) => b.block);

describe("B.A. Computerlinguistik", () => {
  const compulsory = [
    "ASW-BA-01",
    "ASW-BA-02",
    "ASW-BA-03",
    "ISCL-BA-01",
    "ISCL-BA-04",
    "ISCL-BA-05",
    "ISCL-BA-06",
    "ISCL-BA-07",
    "ISCL-BA-08",
    "ISCL-BA-09",
    "ISCL-BA-10",
    "ISCL-BA-11",
  ];
  const keySkills = ["ISCL-BA-02", "ISCL-BA-03"];

  it("passes a complete plan: three core linguistics modules and one more make the 39 ECTS", () => {
    const states = [...compulsory, ...keySkills, "ASW-BA-04", "ASW-BA-05", "ASW-BA-07", "ASW-BA-08", "ISCL-BA-12"].map(
      planned,
    );
    const check = planCheck(ba, states, [], "standard");
    expect(failing(check)).toEqual([]);
    expect(check.sums).toEqual([{ blocks: ["aswKern", "aswWeitere"], ects: 39, min: 39, max: 39, ok: true }]);
    expect(check.ok).toBe(true);
  });

  it("fails with only one of ASW-BA-04, -05 and -07: the other linguistics modules can't stand in", () => {
    const states = [...compulsory, ...keySkills, "ASW-BA-04", "ASW-BA-06", "ASW-BA-08", "ASW-BA-09", "ISCL-BA-12"].map(
      planned,
    );
    const check = planCheck(ba, states, [], "standard");
    expect(failing(check)).toEqual(["aswKern", "aswWeitere"]);
    expect(check.sums[0]).toMatchObject({ ects: 42, ok: false });
  });

  it("meets the Orientierungsprüfung with all five of its modules, 42 ECTS", () => {
    const four = ["ASW-BA-01", "ASW-BA-02", "ASW-BA-03", "ISCL-BA-01"].map((code) => passed(code, 2.0));
    const data = (modules: ModuleState[]) => ({
      catalog: ba,
      calendar,
      profile: profile({ track: "standard" }),
      modules,
      courses: [],
    });
    expect(ectsSummary(data(four), "2027-03-01").orientation).toMatchObject({ ects: 30, met: false });
    expect(ectsSummary(data([...four, passed("ISCL-BA-04", 3.0)]), "2027-03-01").orientation).toMatchObject({
      ects: 42,
      met: true,
    });
  });

  it("has no last study semester and no cap on Zusatzleistungen: its general part sets neither", () => {
    const summary = ectsSummary(
      { catalog: ba, calendar, profile: profile({ track: "standard" }), modules: [], courses: [] },
      "2027-03-01",
    );
    expect(summary.finalDeadline).toBeNull();
    expect(summary.additionalMax).toBeNull();
  });

  it("weights the thesis module 20 %, the other graded modules 80 %, leaves the key skills out and cuts", () => {
    const transcript = [
      passed("ISCL-BA-12", 1.0),
      passed("ISCL-BA-01", 2.3),
      passed("ASW-BA-04", 1.3),
      passed("ISCL-BA-02"),
    ];
    // Rest: (12 · 2,3 + 9 · 1,3) / 21 = 39,3 / 21 = 1,8714…; Gesamtnote 0,2 · 1,0 + 0,8 · 1,8714… = 1,6971…, cut to 1,69.
    const grade = overallGrade(ba, transcript, "standard");
    expect(grade.missing).toEqual([]);
    expect(grade.grade).toBe(1.69);
  });

  it("follows its own 2014 general part: ten working days to withdraw, one retake by the semester after next", () => {
    const procedure = examProcedureOf("ba-computerlinguistik-po2014");
    expect(procedure?.withdrawal).toMatchObject({ writtenWorkingDays: 10, oralWorkingDays: 10, saturdayCounts: false });
    expect(procedure?.retake).toMatchObject({ maxAttempts: 2, withinSemesters: [2], graceWeeks: null });
    expect(procedure?.reconsideration).toBeNull();
    expect(studyRulesOf("ba-computerlinguistik-po2014")?.allExamsBy).toBeNull();
  });
});

describe("M.A. Computerlinguistik", () => {
  const all = ["ISCL-MA-01", "ISCL-MA-02", "ISCL-MA-03", "ISCL-MA-04", "ISCL-MA-05", "ISCL-MA-06", "ISCL-MA-07"];

  it("passes the six 15-ECTS modules and the final module, and refuses a grade no exam or mean can give", () => {
    expect(planCheck(ma, all.map(planned), [], "standard").ok).toBe(true);
    // 0,7 is no grade (AT § 14 Abs. 1 S. 4) and below every mean of grades; a mean such as 1,5 is in `unchecked`.
    const grade = overallGrade(ma, [passed("ISCL-MA-01", 0.7), passed("ISCL-MA-02", 2.0)], "standard");
    expect(grade.invalid).toEqual(["ISCL-MA-01"]);
    expect(grade.grade).toBe(2);
  });

  it("weights the final module 25 % and the rest 75 %, cut to two decimals", () => {
    const transcript = [passed("ISCL-MA-07", 1.3), passed("ISCL-MA-01", 2.0), passed("ISCL-MA-02", 1.7)];
    // Rest: (15 · 2,0 + 15 · 1,7) / 30 = 1,85; Gesamtnote 0,25 · 1,3 + 0,75 · 1,85 = 1,7125, cut to 1,71.
    expect(overallGrade(ma, transcript, "standard").grade).toBe(1.71);
  });

  it("follows the Neuphilologie general part of 2017: two retakes, one working day before a written exam, three before an oral one", () => {
    const procedure = examProcedureOf("ma-computerlinguistik-po2013");
    expect(procedure?.name).toBe("AT M.A. Neuphilologie 2017");
    expect(procedure?.withdrawal).toMatchObject({ writtenWorkingDays: 1, oralWorkingDays: 3 });
    expect(procedure?.retake).toMatchObject({ maxAttempts: 3, withinSemesters: [2, 2] });
  });
});
