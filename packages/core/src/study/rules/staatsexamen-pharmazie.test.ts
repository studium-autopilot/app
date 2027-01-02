/**
 * The Staatsexamen Pharmazie with invented students: the plan, the grade of the Erster Abschnitt from printed shares and the
 * Gesamtnote from its three Abschnitte, and what each asks for, by which printed day.
 */
import { describe, expect, it } from "vitest";
import { profileInCatalog } from "../catalog/lookup";
import { parseCatalog } from "../catalog/load";
import { bundledCatalog } from "../catalog/registry";
import { stateExamEvents } from "../exams/stateExamDates";
import { parseGrade } from "../plan/gradeInput";
import type { ModuleState } from "../plan/status";
import type { StudyProfile } from "../profile";
import { retakeDeadline } from "../regulations/examDates";
import { examProcedureOf } from "../regulations/registry";
import { studyData } from "../testFixtures";
import { studyProgress } from "../view/progress";
import { catalogIssues } from "./check";
import { ectsSummary } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import { targetOutlook } from "./targetOutlook";

const catalog = bundledCatalog("stex-pharmazie-po2008");
const rules = catalog.rules.main;
const codes = catalog.modules.map((module) => module.code);
const passed = (...list: string[]): ModuleState[] => list.map((code) => ({ code, status: "passed" }));
const graded = (grades: Readonly<Record<string, number>>): ModuleState[] =>
  Object.entries(grades).map(([code, grade]) => ({ code, status: "passed", grade }));
const data = (start: string, modules: readonly ModuleState[] = [], leaveSemesters: readonly string[] = []) => {
  const fields: StudyProfile = { programme: catalog.id, studyStart: start, track: "open", leaveSemesters };
  return studyData({ catalog, profile: profileInCatalog(catalog, fields), modules });
};
const block = (id: string): readonly string[] => {
  const pool = rules?.blocks.find((b) => b.id === id)?.pool;
  return pool?.kind === "modules" ? pool.codes : [];
};

/** Fachnoten by hand: Chemie 0,15·(2,3 + 1,7 + 3 + 2) + 0,4·2,15 = 2,21; Biologie 0,15·1 + 0,35·2 + 0,5·1,7 = 1,7; Technologie 0,1·4 + 0,2·3 + 0,15·2,7 + 0,55·1,3 = 2,12. */
const FIRST = {
  "PHARM-1.1": 2.3,
  "PHARM-2.1": 1.7,
  "PHARM-3.1": 3,
  "PHARM-3.2": 2,
  "PHARM-3.3": 2.15,
  "PHARM-2.2": 1,
  "PHARM-4.1": 2,
  "PHARM-4.2": 1.7,
  "PHARM-1.2": 4,
  "PHARM-2.3": 3,
  "PHARM-2.4": 2.7,
  "PHARM-4.3": 1.3,
};

describe("the plan", () => {
  it("counts every Leistung once and is complete only with all of them", () => {
    expect(catalogIssues(catalog)).toEqual([]);
    const all = data("WS 2026/27", passed(...codes));
    expect(ectsSummary(all, "2027-01-02")).toMatchObject({ earned: 29, total: 29, complete: true });
    expect(planCheck(catalog, all.modules, [], all.profile.track).ok).toBe(true);
    for (const left of codes)
      expect(
        ectsSummary(data("WS 2026/27", passed(...codes.filter((code) => code !== left))), "2027-01-02").complete,
        left,
      ).toBe(false);
  });

  it("starts nothing in a term it isn't offered in, for the winter start that is the only one", () => {
    for (const entry of rules?.modelPlan ?? []) {
      if (entry.kind !== "module") continue;
      const module = catalog.modules.find((m) => m.code === entry.code);
      expect(module?.offered, entry.code).toContain(entry.studySemester % 2 === 1 ? "winter" : "summer");
    }
  });

  it("has the Famulatur done in the last break before the application for P1", () => {
    const last = (code: string) =>
      Math.max(
        ...(rules?.modelPlan ?? []).flatMap((e) => (e.kind === "module" && e.code === code ? [e.studySemester] : [])),
      );
    expect(last("PHARM-FAM")).toBe(last("PHARM-P1") - 1);
  });
});

describe("grades", () => {
  const overall = (modules: readonly ModuleState[]) => overallGrade(catalog, modules, "main");

  it("weighs the modules by the Kursfaktor, cuts each Fachnote and weighs them 1,8 to 1,0 to 0,8", () => {
    const first = overall(graded(FIRST));
    expect(first.groups.slice(0, 3).map((group) => group.mean?.toFixed(3))).toEqual(["2.210", "1.700", "2.120"]);
    // (1,8 · 2,21 + 1,7 + 0,8 · 2,12) / 3,6 = 2,0483
    expect(first.parts?.map((part) => part.mean)).toEqual([2.04, null, null]);
    // A third decimal of a Fachnote is gone before the next step: 2,218 counts as 2,21.
    const finer = overall(graded({ ...FIRST, "PHARM-3.3": 2.17 }));
    expect(finer.groups[0]?.mean?.toFixed(3)).toBe("2.218");
    expect(finer.parts?.[0]?.mean).toBe(2.04);
  });

  it("makes the Gesamtnote of two, three and two sevenths", () => {
    const all = overall(graded({ ...FIRST, "PHARM-P2": 1.6, "PHARM-P3": 2.5 }));
    // (2 · 2,04 + 3 · 1,6 + 2 · 2,5) / 7 = 1,982…
    expect(all.grade).toBe(1.98);
    expect(all.parts?.map((part) => part.weight.toFixed(4))).toEqual(["0.2857", "0.4286", "0.2857"]);
  });

  it("keeps a Fachnote open by the share of its modules, not by their number", () => {
    // Four of five modules of Chemie are 60 % of it: 3,3's exam alone still moves 40 %.
    const four = graded({ "PHARM-1.1": 2, "PHARM-2.1": 2, "PHARM-3.1": 2, "PHARM-3.2": 2 });
    expect(overall(four).groups[0]).toMatchObject({ ects: 4, settled: expect.closeTo(0.6, 9) });
    const rest = graded({ ...FIRST, "PHARM-P2": 2, "PHARM-P3": 2 }).filter((m) => !block("chemistry").includes(m.code));
    const open = [...four, ...rest.map((m) => ({ ...m, grade: 2 }))];
    // All else 2,0: for 1,90 the open 0,4 · 0,5 · 2/7 of the grade has to bring 0,1, so the exam may be 2 − 1,75.
    expect(targetOutlook(catalog, open, "main", 1.9)).toEqual({ kind: "unreachable" });
    expect(targetOutlook(catalog, open, "main", 1.95)).toEqual({ kind: "needs", average: 1.12 });
  });

  it("counts a module recognised without a grade for nothing, and waits for nothing from it", () => {
    const states = graded(FIRST).map((m): ModuleState =>
      m.code === "PHARM-3.3" ? { code: m.code, status: "recognised" } : m,
    );
    expect(overall(states).groups[0]).toMatchObject({ mean: expect.closeTo(2.25, 9), settled: expect.closeTo(1, 9) });
  });

  it("takes the mean of two examiners, which is no step of the scale", () => {
    expect(parseGrade("2,15", catalog.grades)).toEqual({ kind: "grade", value: 2.15 });
    expect(parseGrade("0,7", catalog.grades)).toEqual({ kind: "invalid" });
    expect(parseGrade("2,15", bundledCatalog("ecoba-po2023").grades)).toEqual({ kind: "invalid" });
  });

  it("refuses a catalog whose printed shares don't add up", () => {
    const modules = catalog.modules.map((m) => (m.code === "PHARM-3.3" ? { ...m, gradeWeight: 0.3 } : m));
    expect(parseCatalog({ ...catalog, modules })).toMatchObject({ kind: "invalid" });
  });
});

describe("the three Abschnitte", () => {
  const exams = (start: string, today: string, modules: ModuleState[] = [], leave: readonly string[] = []) =>
    studyProgress(data(start, modules, leave), today).stateExams;
  const days = (start: string, leave: readonly string[] = []) =>
    exams(start, "2027-01-02", [], leave).map((exam) => exam.applyBy);

  it("ask for what the ordinances ask for", () => {
    const [first, second, third] = exams("WS 2026/27", "2027-01-02");
    expect(first).toMatchObject({ decidedBy: "university" });
    expect(first?.required).toHaveLength(13);
    expect(second?.required).toEqual(["PHARM-P1", ...block("advancedProofs")]);
    expect(second?.required).toHaveLength(12);
    expect(second?.decidedBy).toBeUndefined();
    expect(third?.required).toEqual(["PHARM-P2", "PHARM-PA", "PHARM-BU"]);
  });

  it("have to be applied for by the printed day, later by a leave semester", () => {
    expect(days("WS 2026/27")).toEqual(["2028-07-15", "2030-06-20", "2031-09-01"]);
    expect(days("WS 2025/26")).toEqual(["2027-07-15", "2029-06-20", "2030-09-01"]);
    expect(days("WS 2026/27", ["SS 2027"])).toEqual(["2029-01-31", "2031-01-20", "2032-03-01"]);
  });

  const dates = (today: string, start: string, modules: readonly ModuleState[] = []) =>
    stateExamEvents(data(start, modules), today).map(({ moduleCode, category, start: day, sourceText }) =>
      [moduleCode, category, day, sourceText].join(" "),
    );

  it("stand among the dates with whoever prints them, the last day for missing papers too", () => {
    expect(dates("2027-06-01", "WS 2025/26")).toEqual([
      "PHARM-P1 deadline 2027-07-15 Pharmazeutisches Institut, Alternatives Prüfungsverfahren",
      "PHARM-P1 deadline 2027-09-30 Pharmazeutisches Institut, Alternatives Prüfungsverfahren",
      "PHARM-P2 deadline 2029-06-20 Landesprüfungsamt Baden-Württemberg",
      "PHARM-P3 deadline 2030-09-01 Landesprüfungsamt Baden-Württemberg",
    ]);
    expect(dates("2027-01-02", "WS 2022/23").slice(0, 2)).toEqual([
      "PHARM-P1 deadline 2027-01-31 Pharmazeutisches Institut, Alternatives Prüfungsverfahren",
      "PHARM-P1 deadline 2027-03-31 Pharmazeutisches Institut, Alternatives Prüfungsverfahren",
    ]);
    const registered: ModuleState[] = [{ code: "PHARM-P3", status: "registered" }];
    expect(dates("2027-01-02", "WS 2021/22", registered)).toContain(
      "PHARM-P3 exam 2026-11-01 Landesprüfungsamt Baden-Württemberg",
    );
  });

  it("date the repeat of a module by the following semester, and only the first", () => {
    const procedure = examProcedureOf(catalog.id);
    if (!procedure) throw new Error("no procedure");
    expect(retakeDeadline(procedure, "WS 2026/27")).toBe("SS 2027");
    expect(retakeDeadline(procedure, "SS 2027", 2)).toBeNull();
    expect(procedure.illness?.certificate).toMatchObject({ workingDays: 3 });
  });
});
