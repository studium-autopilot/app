/**
 * The Staatsexamen Medizin and Staatsexamen Zahnmedizin with invented students: complete plans for both starts, proofs that run over
 * several semesters, and what each state exam asks for, by when.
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
import { semesterModules } from "./semesterModules";
import { orientationRuleOf } from "./track";
import type { ProgrammeCatalog } from "./types";

const medicine = bundledCatalog("stex-humanmedizin-po2016");
const dentistry = bundledCatalog("stex-zahnmedizin-po2022");

const passed = (...codes: string[]): ModuleState[] => codes.map((code) => ({ code, status: "passed" }));
const data = (catalog: ProgrammeCatalog, studyStart: string, modules: readonly ModuleState[] = []) => {
  const fields: StudyProfile = { programme: catalog.id, studyStart, track: "open", leaveSemesters: [] };
  return studyData({ catalog, profile: profileInCatalog(catalog, fields), modules });
};
const exam = (catalog: ProgrammeCatalog, code: string, start: string, today: string, modules: ModuleState[] = []) => {
  const status = studyProgress(data(catalog, start, modules), today).stateExams.find((e) => e.module === code);
  if (!status) throw new Error(code);
  return status;
};
const block = (catalog: ProgrammeCatalog, id: string): readonly string[] => {
  const pool = catalog.rules.winter?.blocks.find((b) => b.id === id)?.pool;
  return pool?.kind === "modules" ? pool.codes : [];
};
const M1_PROOFS = [...block(medicine, "preclinical"), ...block(medicine, "beforeM1")];

describe.each([
  ["Medizin", medicine, 64],
  ["Zahnmedizin", dentistry, 51],
] as const)("Staatsexamen %s", (_name, catalog, total) => {
  const codes = catalog.modules.map((module) => module.code);

  it.each(["WS 2026/27", "SS 2027"])(
    "counts every proof once and is complete only with all of them, from %s",
    (start) => {
      expect(catalogIssues(catalog)).toEqual([]);
      const all = data(catalog, start, passed(...codes));
      expect(ectsSummary(all, "2027-01-02")).toMatchObject({ earned: total, total, complete: true });
      expect(planCheck(catalog, all.modules, [], all.profile.track).ok).toBe(true);
      for (const left of codes) {
        const short = data(catalog, start, passed(...codes.filter((code) => code !== left)));
        expect(ectsSummary(short, "2027-01-02").complete, left).toBe(false);
      }
    },
  );

  it("offers every course in the terms both plans put it in", () => {
    for (const module of catalog.modules) {
      const terms = Object.entries(catalog.rules).flatMap(([track, rules]) =>
        rules.modelPlan.flatMap((entry) =>
          entry.kind === "module" && entry.code === module.code
            ? [(entry.studySemester % 2 === 1) === (track === "winter") ? "winter" : "summer"]
            : [],
        ),
      );
      expect([...module.offered].sort(), module.code).toEqual([...new Set(terms)].sort());
    }
  });
});

describe("proofs over several semesters", () => {
  const inSemester = (start: string, today: string, modules: ModuleState[] = []) =>
    semesterModules(data(medicine, start, modules), today);

  it("stand in every semester they run in until they are passed, and count in the last", () => {
    // Innere Medizin runs in 5 and 6 and is complete in 9: started in WS 2024/25 that is WS 2026/27, SS 2027 and WS 2028/29.
    expect(inSemester("WS 2024/25", "2026-11-02")).toContain("HM-30");
    expect(inSemester("WS 2024/25", "2027-05-03")).toContain("HM-30");
    expect(inSemester("WS 2024/25", "2027-11-02")).not.toContain("HM-30");
    expect(inSemester("WS 2024/25", "2028-11-02")).toContain("HM-30");
    const columns = studyProgress(data(medicine, "WS 2024/25"), "2026-11-02").semesters;
    const row = (n: number) => columns[n - 1]?.modules.find((module) => module.code === "HM-30");
    expect([5, 6, 7, 8, 9].map((n) => row(n)?.ects)).toEqual([0, 0, undefined, undefined, 1]);
  });

  it("follow the semester the student chose instead of the plan", () => {
    const later: ModuleState[] = [{ code: "HM-30", status: "open", plannedSemester: "WS 2027/28" }];
    expect(inSemester("WS 2024/25", "2026-11-02", later)).not.toContain("HM-30");
    expect(inSemester("WS 2024/25", "2027-11-02", later)).toContain("HM-30");
  });
});

describe("state exams", () => {
  it("name what is still missing, the exam before them included", () => {
    const some = passed(...M1_PROOFS.slice(2));
    expect(exam(medicine, "HM-M1", "WS 2025/26", "2027-05-03", some)).toMatchObject({
      passed: false,
      required: M1_PROOFS,
      missing: M1_PROOFS.slice(0, 2),
    });
    const second = exam(medicine, "HM-M2", "WS 2025/26", "2027-05-03", passed(...M1_PROOFS));
    expect(second.required[0]).toBe("HM-M1");
    expect(second.required).toHaveLength(1 + 22 + 14 + 5 + 1);
    expect(second.missing).toEqual(second.required);
    expect(exam(medicine, "HM-M3", "WS 2025/26", "2027-05-03", []).required).toEqual(["HM-M2", "HM-PJ"]);
  });

  it("have to be applied for by the printed day of their semester, whichever term the student began in", () => {
    const days = (catalog: ProgrammeCatalog, start: string) =>
      studyProgress(data(catalog, start), "2027-01-02").stateExams.map((e) => e.applyBy);
    expect(days(medicine, "WS 2026/27")).toEqual(["2028-06-10", "2031-06-10", "2032-06-10"]);
    expect(days(medicine, "SS 2026")).toEqual(["2028-01-10", "2031-01-10", "2032-01-10"]);
    expect(days(dentistry, "WS 2026/27")).toEqual(["2028-06-10", "2029-06-10", "2031-06-10"]);
    expect(days(dentistry, "SS 2026")).toEqual(["2028-01-10", "2029-01-10", "2031-01-10"]);
  });

  it("keep a day that has just passed until their semester is over, then name the next one", () => {
    expect(exam(medicine, "HM-M1", "SS 2025", "2027-01-10").applyBy).toBe("2027-01-10");
    expect(exam(medicine, "HM-M1", "SS 2025", "2027-01-11").applyBy).toBe("2027-01-10");
    expect(exam(medicine, "HM-M1", "SS 2025", "2027-04-02").applyBy).toBe("2027-06-10");
    expect(exam(medicine, "HM-M1", "SS 2024", "2026-11-02").applyBy).toBe("2027-01-10");
    expect(exam(medicine, "HM-M1", "SS 2024", "2027-06-11").applyBy).toBe("2028-01-10");
  });

  it("need no application once registered, passed or failed: the office summons to the repeat itself", () => {
    for (const status of ["registered", "passed", "failed"] as const)
      expect(
        exam(medicine, "HM-M1", "SS 2025", "2027-01-02", [{ code: "HM-M1", status }]).applyBy,
        status,
      ).toBeUndefined();
  });

  it("keep their day while the exam is only planned: nobody has applied yet", () => {
    const planned = (code: string): ModuleState[] => [{ code, status: "planned" }];
    expect(exam(medicine, "HM-M1", "SS 2025", "2027-01-02", planned("HM-M1")).applyBy).toBe("2027-01-10");
    const third = exam(dentistry, "ZM-Z3", "WS 2022/23", "2027-01-02", planned("ZM-Z3"));
    expect(third).toMatchObject({ applyBy: "2027-06-10", latest: { applied: true, met: false } });
  });

  it("are repeated on the office's summons, however the repeat is planned, and twice at most", () => {
    const repeat = (status: ModuleState["status"], attempt?: number) =>
      exam(medicine, "HM-M1", "SS 2025", "2027-05-03", [{ code: "HM-M1", status, ...(attempt ? { attempt } : {}) }]);
    for (const state of [repeat("failed"), repeat("failed", 2), repeat("planned", 2), repeat("open", 3)]) {
      expect(state.repeat).toBe("summons");
      expect(state.applyBy).toBeUndefined();
    }
    expect(repeat("failed", 3).repeat).toBe("over");
    expect(repeat("registered", 3).repeat).toBeUndefined();
  });

  it("never name one day for two exams in a row", () => {
    // Both planned semesters are over: the M2 can only follow the M1.
    const [first, second] = studyProgress(data(medicine, "WS 2018/19"), "2026-11-02").stateExams;
    expect(first?.applyBy).toBe("2027-01-10");
    expect(second?.applyBy).toBeUndefined();
  });

  it("have a last study semester in Zahnmedizin, for the Z3 only to apply by", () => {
    const at = (code: string, modules: ModuleState[] = []) =>
      exam(dentistry, code, "WS 2026/27", "2027-01-02", modules).latest;
    expect(at("ZM-Z1")).toEqual({ date: "2030-09-30", applied: false, met: false });
    expect(at("ZM-Z2")).toEqual({ date: "2032-09-30", applied: false, met: false });
    expect(at("ZM-Z3")).toEqual({ date: "2036-09-30", applied: true, met: false });
    expect(at("ZM-Z1", [{ code: "ZM-Z1", status: "registered" }])?.met).toBe(false);
    expect(at("ZM-Z3", [{ code: "ZM-Z3", status: "registered" }])?.met).toBe(true);
    expect(exam(medicine, "HM-M1", "WS 2026/27", "2027-01-02").latest).toBeUndefined();
  });

  it("stand as milestones with their day, and Zahnmedizin's first proof with its semester", () => {
    const kinds = (catalog: ProgrammeCatalog) =>
      studyProgress(data(catalog, "WS 2026/27"), "2027-01-02").milestones.map((m) => `${m.kind} ${m.index} ${m.date}`);
    expect(kinds(medicine)).toEqual(
      expect.arrayContaining(["stateExamApplication 0 2028-06-10", "stateExamApplication 2 2032-06-10"]),
    );
    expect(kinds(medicine).some((kind) => kind.startsWith("stateExamLatest"))).toBe(false);
    expect(kinds(dentistry)).toEqual(
      expect.arrayContaining(["furtherDeadline 0 2027-09-30", "stateExamLatest 0 2030-09-30"]),
    );
  });
});

describe("Zahnmedizin's first proof", () => {
  it("is met by any one of the ten for the Z1, and marks none of them", () => {
    const met = (...codes: string[]) =>
      ectsSummary(data(dentistry, "WS 2026/27", passed(...codes)), "2027-01-02").furtherDeadlines?.[0];
    expect(met()).toMatchObject({ kind: "firstProof", ects: 0, required: 1, met: false, deadline: "2027-09-30" });
    expect(met("ZM-09")).toMatchObject({ met: true });
    // Who has passed the Z1 had proofs before it, ticked here or not: never "verpasst" in red.
    expect(met("ZM-Z1")).toMatchObject({ met: true });
    // The Biologie lecture is no Leistungsnachweis of the ZApprO.
    expect(met("ZM-01")).toMatchObject({ met: false });
    const rules = dentistry.rules.winter;
    expect(rules && orientationRuleOf(rules, "ZM-09")).toBeUndefined();
  });
});

it("says what ends the right to be examined where the Studienordnung does, with Zahnmedizin's exception", () => {
  const ends = "erlischt der Prüfungsanspruch";
  for (const { id } of [medicine, dentistry])
    expect(examProcedureOf(id)?.retake.wording).toContain(`endgültig nicht bestanden, ${ends}. Staatsprüfungen`);
  const limits = studyRulesOf(dentistry.id)?.further?.[0]?.wording;
  expect(limits).toContain(`zum Z3 angemeldet bis zum Ende des 20., sonst ${ends}.`);
  expect(limits).toContain("Anders, wenn du die Verspätung nicht zu vertreten hast");
});

describe("grades", () => {
  const graded = (catalog: ProgrammeCatalog, grades: Record<string, number>) =>
    overallGrade(
      catalog,
      Object.entries(grades).map(([code, grade]): ModuleState => ({ code, status: "passed", grade })),
      "winter",
      [],
    );

  it("are the mean of M1, M2 and M3 in Medizin, whatever the faculty's courses brought", () => {
    // (2.5 + 2 + 1) / 3 = 1.833…
    expect(graded(medicine, { "HM-M1": 2.5, "HM-M2": 2, "HM-M3": 1, "HM-30": 4, "HM-16": 3 }).grade).toBe(1.83);
    expect(graded(medicine, { "HM-30": 1 }).grade).toBeNull();
    // ÄApprO § 33: formed from all three, so before the last one each stands by its name and no mean of some is a grade.
    expect(graded(medicine, { "HM-M1": 2.5, "HM-M2": 2 })).toMatchObject({
      grade: null,
      partial: [
        { name: "M1", grade: 2.5 },
        { name: "M2", grade: 2 },
      ],
      groups: [{ open: true }],
    });
  });

  it("form none at all in Zahnmedizin", () => {
    expect(graded(dentistry, { "ZM-Z1": 1.2, "ZM-Z2": 1.83, "ZM-Z3": 2 })).toMatchObject({ none: true, grade: null });
    expect(graded(medicine, {}).none).toBeUndefined();
  });

  it("can be entered as the state exams give them", () => {
    const grade = (text: string, catalog: ProgrammeCatalog) => parseGrade(text, catalog.grades).kind;
    expect(["1,2", "1,83", "2,16", "5"].map((text) => grade(text, dentistry))).toEqual([
      "grade",
      "grade",
      "grade",
      "grade",
    ]);
    expect(["1,84", "4,1"].map((text) => grade(text, dentistry))).toEqual(["invalid", "invalid"]);
    expect(["2,5", "3", "1,3"].map((text) => grade(text, medicine))).toEqual(["grade", "grade", "invalid"]);
  });
});
