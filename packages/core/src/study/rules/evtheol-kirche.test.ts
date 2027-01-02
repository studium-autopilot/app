/**
 * The Kirchlicher Abschluss (PO I 2010) and the Diplom (2019) in Evangelische Theologie with invented students: which pairs of
 * modules make a complete plan, the grade from the final exam alone, and the Zwischenprüfung's days.
 */
import { describe, expect, it } from "vitest";
import { profileInCatalog } from "../catalog/lookup";
import { bundledCatalog } from "../catalog/registry";
import { parseGrade } from "../plan/gradeInput";
import type { ModuleState } from "../plan/status";
import type { StudyProfile } from "../profile";
import { examProcedureOf, studyRulesOf } from "../regulations/registry";
import { studyData } from "../testFixtures";
import { studyProgress } from "../view/progress";
import { catalogIssues } from "./check";
import { ectsSummary } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import type { ProgrammeCatalog } from "./types";

const TODAY = "2027-01-02";
const church = bundledCatalog("evtheol-kirchlicher-abschluss-po2010");
const diploma = bundledCatalog("evtheol-diplom-po2019");

const passed = (codes: readonly string[]): ModuleState[] => codes.map((code) => ({ code, status: "passed" }));
const data = (catalog: ProgrammeCatalog, modules: readonly ModuleState[] = [], fields: Partial<StudyProfile> = {}) => {
  const profile = { programme: catalog.id, studyStart: "WS 2026/27", track: "open", leaveSemesters: [], ...fields };
  return studyData({ catalog, profile: profileInCatalog(catalog, profile), modules });
};

describe.each([
  ["Kirchlicher Abschluss", church, "EvTh-Zwi-Prüf", "EvTh-Exam"],
  ["Diplom", diploma, "AA.G.10", "AA.E.4"],
] as const)("Evangelische Theologie, %s", (_name, catalog, intermediate, final) => {
  const rules = catalog.rules.standard!;
  const planCodes = [...new Set(rules.modelPlan.flatMap((entry) => (entry.kind === "module" ? [entry.code] : [])))];

  /** The plan's free courses, which the student enters. */
  const free = rules.modelPlan.flatMap((entry, i) =>
    entry.kind === "block"
      ? [{ id: `own-${i}`, title: `Übung ${i}`, ects: entry.ects, block: entry.blocks[0]!, passed: true }]
      : [],
  );

  it("is sound, and its plan makes 300 CP with the free courses a student enters", () => {
    expect(catalogIssues(catalog)).toEqual([]);
    expect(planCheck(catalog, passed(planCodes), free, "open").ok).toBe(true);
    const without = planCheck(catalog, passed(planCodes), [], "open");
    expect(without.blocks.filter((block) => block.state !== "ok").map((block) => block.block)).toEqual([
      "wahl-grund",
      "wahl-haupt",
    ]);
    const all = { ...data(catalog, passed(planCodes)), courses: free };
    expect(ectsSummary(all, TODAY)).toMatchObject({ earned: 300, total: 300, complete: true });
    const load = Array(10).fill(0) as number[];
    for (const { studySemester, ects } of rules.modelPlan) load[studySemester - 1]! += ects;
    expect(load).toEqual([33, 30, 32, 29, 30, 30, 32, 32, 28, 24]);
  });

  const pool = (id: string): readonly string[] => {
    const own = rules.blocks.find((block) => block.id === id)?.pool;
    return own && "codes" in own ? own.codes : [];
  };

  it("takes one Basismodul of each pair with the Proseminararbeit, never none or both", () => {
    const sumOf = (codes: readonly string[]) =>
      planCheck(catalog, passed(codes), [], "open").sums.find((sum) => sum.blocks.includes("basis-at"));
    const [atPaper, at] = pool("basis-at");
    const [ntPaper, nt] = pool("basis-nt");
    expect(sumOf([atPaper!, nt!])).toMatchObject({ ects: 21, ok: true });
    expect(sumOf([at!, ntPaper!])).toMatchObject({ ects: 21, ok: true });
    expect(sumOf([at!, nt!])).toMatchObject({ ok: false });
    expect(sumOf([atPaper!, ntPaper!])).toMatchObject({ ok: false });
  });

  it("takes three of the four Aufbaumodule with the Hauptseminararbeit", () => {
    const pairs = ["aufbau-at", "aufbau-nt", "aufbau-kg", "aufbau-st"].map(pool);
    const withPapers = (papers: number) => {
      const codes = pairs.map(([paper, without], i) => (i < papers ? paper! : without!));
      return planCheck(catalog, passed(codes), [], "open").sums.find((sum) => sum.blocks.includes("aufbau-at"))?.ok;
    };
    expect([2, 3, 4].map(withPapers)).toEqual([false, true, false]);
  });

  it("forms the grade from the final exam alone, one decimal, cut", () => {
    const graded = passed(planCodes).map((state) => ({ ...state, grade: state.code === final ? 2.2 : 4 }));
    expect(overallGrade(catalog, graded, "open").grade).toBe(2.2);
    // A mean of several parts can be any tenth, the app's field takes it.
    for (const text of ["1,1", "1,7", "2,2"]) expect(parseGrade(text, catalog.grades).kind, text).toBe("grade");
    expect(parseGrade("4,1", catalog.grades).kind).toBe("invalid");
    expect(
      overallGrade(
        catalog,
        graded.filter((state) => state.code !== final),
        "open",
      ).grade,
    ).toBeNull();
    expect(studyRulesOf(catalog.id)?.grade).toMatchObject({ decimals: 1, cut: true });
  });

  it("plans the Zwischenprüfung for semester 4, by semester 6 at the latest and up to two later for languages", () => {
    const summary = (fields: Partial<StudyProfile> = {}) => ectsSummary(data(catalog, [], fields), TODAY);
    expect(summary().orientation).toBeNull();
    expect(summary().furtherDeadlines).toMatchObject([
      { kind: "intermediateExam", due: "2028-09-30", deadline: "2029-09-30", languageSemesters: 2, met: false },
    ]);
    expect(summary({ leaveSemesters: ["SS 2028"] }).furtherDeadlines?.[0]?.deadline).toBe("2030-03-31");
    expect(ectsSummary(data(catalog, passed([intermediate])), TODAY).furtherDeadlines?.[0]?.met).toBe(true);
  });

  it("never calls it missed: the app can't know who still has semesters for a language", () => {
    const exam = (studyStart: string, modules: ModuleState[] = []) =>
      studyProgress(data(catalog, modules, { studyStart }), TODAY).milestones.find((m) => m.kind === "furtherDeadline");
    expect(exam("WS 2026/27")).toMatchObject({ done: false, past: false });
    expect(exam("WS 2022/23")).toMatchObject({ date: "2025-09-30", done: null, past: true });
    expect(exam("WS 2022/23", passed([intermediate]))).toMatchObject({ done: true });
  });

  it("names the three languages where they are a condition, and says nowhere that the right to be examined is lost", () => {
    const words = JSON.stringify([studyRulesOf(catalog.id), examProcedureOf(catalog.id), catalog]);
    const title = studyRulesOf(catalog.id)?.further?.map((entry) => entry.title);
    expect(title).toContain("Latinum, Graecum und Hebraicum");
    expect(words).toContain("Geschäftsstelle Examen");
    expect(words).not.toMatch(/Prüfungsanspruch|verlierst|erlischt/);
  });
});
