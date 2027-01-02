/**
 * The B.Sc. Sportwissenschaft with its four Profile (PO 2026) and the three of the PO 2018, with invented students: a complete plan
 * passes, a typical mistake fails, small transcripts give the Gesamtnote worked out by hand, module 5 (PO 2026) and the
 * Orientierungsprüfung (PO 2018) are due when the ordinance says, and the picker finds each programme by its Profil.
 */
import { describe, expect, it } from "vitest";
import { isModuleCode, moduleCodeInText } from "../../moduleCode";
import { searchProgrammes } from "../catalog/programmeSearch";
import { bundledCatalog, PROGRAMMES } from "../catalog/registry";
import { listedProgrammeOf } from "../catalog/universityProgrammes";
import type { ModuleState } from "../plan/status";
import { retakeDeadline, withdrawalDeadline } from "../regulations/examDates";
import { moduleProcedureOf } from "../regulations/partRules";
import { examProcedureOf, generalPart, studyRulesOf } from "../regulations/registry";
import { calendar, profile, state, studyData } from "../testFixtures";
import { studyProgress } from "../view/progress";
import { attemptsExhausted } from "../view/resitDue";
import { ectsSummary, type OwnCourse } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";

const PROFILES = {
  Gesundheitsförderung: "gesundheitsfoerderung",
  Sportmanagement: "sportmanagement",
  "Medien und Kommunikation": "medien-und-kommunikation",
  "Coaching im Sport": "coaching-im-sport",
} as const;
const po2026 = (slug: string) => bundledCatalog(`bsc-sportwissenschaft-${slug}-po2026`);
const po2018 = (slug: string) => bundledCatalog(`bsc-sportwissenschaft-${slug}-po2018`);

const numbered = (prefix: string, count: number) => Array.from({ length: count }, (_, i) => `${prefix}${i + 1}`);
const planned = (codes: readonly string[]): ModuleState[] => codes.map((code) => ({ code, status: "planned" }));
const passed = (code: string, grade?: number): ModuleState => ({
  code,
  status: "passed",
  ...(grade !== undefined ? { grade } : {}),
});
const course = (block: string, ects: number, grade?: number): OwnCourse => ({
  id: block,
  title: "Sprachkurs",
  ects,
  passed: true,
  block,
  ...(grade !== undefined ? { grade } : {}),
});
const failing = (check: ReturnType<typeof planCheck>) =>
  check.blocks.filter((b) => b.state !== "ok").map((b) => [b.block, b.state]);
const total = (check: ReturnType<typeof planCheck>) => check.blocks.reduce((sum, b) => sum + b.ects, 0);
const summaryOf = (catalog: ReturnType<typeof po2026>, modules: readonly ModuleState[], today: string) =>
  ectsSummary({ catalog, calendar, profile: profile({ track: "standard" }), modules, courses: [] }, today);

const common26 = [...numbered("SPW-BS-", 7), "SPW-BE-0", "SPW-BE-1", "SPW-BE-2"];
const wiwi = ["B110", "S100", "B180"];
const plans2026: Record<string, readonly string[]> = {
  gesundheitsfoerderung: [...common26, ...numbered("SPW-BS-11_Ges ", 5), ...numbered("SPW-BS-12_Med ", 4)],
  sportmanagement: [...common26, ...numbered("SPW-BS-11_SM ", 5), ...wiwi, "E170", "B200", "B220", "B321"],
  "medien-und-kommunikation": [
    ...common26,
    ...numbered("SPW-BS-11_MK ", 5),
    "MEW-G1",
    "MEW-F1",
    "MEW-F2",
    "SPW-BS-12_MeWi 4",
  ],
  "coaching-im-sport": [...common26, ...numbered("SPW-BS-11_Coa ", 5), ...numbered("SPW-BS-12_Coa ", 4)],
};
const common18 = numbered("SPW-BS18-", 10);
const plans2018: Record<string, readonly string[]> = {
  gesundheitsfoerderung: [
    ...common18,
    ...numbered("SPW-BS18-11_Ges ", 4),
    "SPW-BS-12_Med 1",
    "SPW-BS18-12_Med 2",
    "SPW-BS18-12_Med 3",
    "SPW-BS18-12_Med 4",
  ],
  sportmanagement: [
    ...common18,
    ...numbered("SPW-BS18-11_SM ", 4),
    ...wiwi,
    "SPW-BS18-12_WiWi 3",
    "B130",
    "B240",
    "B290",
  ],
  "medien-und-kommunikation": [
    ...common18,
    ...numbered("SPW-BS18-11_MK ", 4),
    "MEWB-G1",
    "MEWB-G2",
    "MEWB-G3",
    "SPW-BS18-12_MeWi 4",
    "SPW-BS18-12_MeWi 5",
  ],
};
const skills18 = [course("itLanguages", 9), course("professionale", 12)];

describe("B.Sc. Sportwissenschaft, PO 2026", () => {
  it.each(Object.entries(plans2026))("passes a complete plan with 180 CP: %s", (slug, codes) => {
    const check = planCheck(po2026(slug), planned(codes), [course("skills", 21)], "standard");
    expect(failing(check)).toEqual([]);
    expect(check.ok).toBe(true);
    expect(total(check)).toBe(180);
  });

  it("fails with both Rechnungswesen and Finanzierung and only one further BWL module", () => {
    const codes = (plans2026.sportmanagement ?? []).filter((code) => code !== "B321");
    expect(
      failing(planCheck(po2026("sportmanagement"), planned([...codes, "B130"]), [course("skills", 21)], "standard")),
    ).toEqual([
      ["accounting", "over"],
      ["management", "under"],
    ]);
  });

  it.each(Object.entries(plans2026))(
    "is complete with every module passed, and not with module 5 open: %s",
    (slug, codes) => {
      const states = [...codes, "SPW-BS-13"].map((code) => passed(code));
      expect(summaryOf(po2026(slug), states, "2029-10-01")).toMatchObject({ earned: 180, complete: true });
      const open = states.filter((s) => s.code !== "SPW-BS-5");
      const summary = summaryOf(po2026(slug), open, "2029-10-01");
      expect(summary).toMatchObject({ earned: 168, complete: false });
      expect(summary.blocks.find((b) => b.block === "foundations")).toMatchObject({ earned: 54, min: 66 });
    },
  );

  it("weighs every graded module by its CP, without Praktikum and Schlüsselqualifikationen (BT § 15)", () => {
    const states = [
      passed("SPW-BS-1", 2.0),
      passed("SPW-BS-5", 1.7),
      passed("B110", 2.3),
      passed("SPW-BS-11_SM 1", 1.3),
      passed("SPW-BS-11_SM 4"),
      passed("SPW-BS-11_SM 5", 1.0),
    ];
    // 6 · 2,0 + 12 · 1,7 + 6 · 2,3 + 9 · 1,3 + 12 · 1,0 = 69,9; 69,9 / 45 = 1,553, cut to 1,55.
    const grade = overallGrade(po2026("sportmanagement"), states, "standard", [course("skills", 21, 4.0)]);
    expect(grade.grade).toBe(1.55);
    expect(grade.missing).toEqual([]);
  });

  it("wants module 5 by the end of the 4th study semester (BT § 13), and calls it no Orientierungsprüfung", () => {
    for (const slug of Object.values(PROFILES)) {
      const open = summaryOf(po2026(slug), [passed("SPW-BS-1", 2.0)], "2027-03-01").orientation;
      expect(open, slug).toMatchObject({
        kind: "moduleDeadline",
        met: false,
        ects: 0,
        required: 12,
        deadline: "2028-09-30",
      });
      expect(summaryOf(po2026(slug), [passed("SPW-BS-5", 2.0)], "2027-10-01").orientation?.met, slug).toBe(true);
      expect(studyRulesOf(`bsc-sportwissenschaft-${slug}-po2026`)).toMatchObject({
        po: { from: "WS 2026/27", until: null },
        allExamsBy: { studySemester: 12 },
        additional: { maxEcts: 30 },
      });
    }
  });
});

describe("B.Sc. Sportwissenschaft, PO 2018", () => {
  it.each(Object.entries(plans2018))("passes a complete plan with 180 CP: %s", (slug, codes) => {
    const check = planCheck(po2018(slug), planned(codes), skills18, "standard");
    expect(failing(check)).toEqual([]);
    expect(check.ok).toBe(true);
    expect(total(check)).toBe(180);
  });

  it("doesn't count the PO 2026's 9 CP module 12_Med 2 for its own with 12 CP", () => {
    const codes = (plans2018.gesundheitsfoerderung ?? []).map((code) =>
      code === "SPW-BS18-12_Med 2" ? "SPW-BS-12_Med 2" : code,
    );
    const summary = summaryOf(
      po2018("gesundheitsfoerderung"),
      [...codes, "SPW-BS18-13", "SPW-BS18-14"].map((code) => passed(code)),
      "2030-10-01",
    );
    expect(summary).toMatchObject({ earned: 168, complete: false });
    expect(summary.blocks.find((b) => b.block === "supplement")).toMatchObject({ earned: 33, min: 45 });
  });

  it("weighs every graded module by its CP and cuts after two decimals (BT § 13, AT § 23 Abs. 2)", () => {
    const states = [
      passed("SPW-BS18-5", 2.3),
      passed("SPW-BS-12_Med 1", 1.7),
      passed("SPW-BS18-12_Med 4", 2.0),
      passed("SPW-BS18-11_Ges 3"),
      passed("SPW-BS18-11_Ges 4", 1.3),
    ];
    // 9 · 2,3 + 12 · 1,7 + 15 · 2,0 + 12 · 1,3 = 86,7; 86,7 / 48 = 1,806, cut to 1,80.
    expect(overallGrade(po2018("gesundheitsfoerderung"), states, "standard", skills18).grade).toBe(1.8);
  });

  it.each([
    ["gesundheitsfoerderung", "SPW-BS-12_Med 1", 21],
    ["sportmanagement", "B110", 15],
    ["medien-und-kommunikation", "MEWB-G1", 21],
  ])("has the Orientierungsprüfung of module 5 and the Profil's first module: %s", (slug, second, required) => {
    const half = summaryOf(po2018(slug), [passed("SPW-BS18-5", 2.0)], "2027-10-01").orientation;
    // Due by the end of the 2nd study semester, lost for good after the 3rd (AT § 7b): the app dates the loss.
    expect(half).toMatchObject({
      kind: "orientationExam",
      met: false,
      ects: 9,
      required,
      deadline: "2028-03-31",
    });
    const both = [passed("SPW-BS18-5", 2.0), passed(second, 3.0)];
    expect(summaryOf(po2018(slug), both, "2027-10-01").orientation?.met).toBe(true);
  });

  it("runs until 31.03.2031 under its own general part: withdrawal up to five working days before", () => {
    for (const slug of Object.keys(plans2018)) {
      const id = `bsc-sportwissenschaft-${slug}-po2018`;
      expect(studyRulesOf(id)?.po.until, id).toBe("2031-03-31");
      expect(examProcedureOf(id)).toMatchObject({
        withdrawal: { writtenWorkingDays: 5, oralWorkingDays: 5 },
        retake: { maxAttempts: 3 },
      });
    }
  });
});

describe("B.Sc. Sportwissenschaft, PO 2018: exams with rules of their own", () => {
  const slugs = Object.keys(plans2018);

  it.each(slugs)("gives the Orientierungsprüfung one retake, in the following semester (AT § 7b S. 2): %s", (slug) => {
    const catalog = po2018(slug);
    const orientation = catalog.rules.standard?.orientation?.modules ?? [];
    expect(orientation).toHaveLength(2);
    for (const { code } of catalog.modules) {
      const procedure = moduleProcedureOf(catalog, code)!;
      const failedTwice = state(code, { status: "failed", attempt: 2 });
      const once = orientation.includes(code);
      expect(retakeDeadline(procedure, "WS 2026/27"), code).toBe(once ? "SS 2027" : "WS 2027/28");
      expect(attemptsExhausted(catalog, code, failedTwice), code).toBe(once);
      expect(attemptsExhausted(catalog, code, { ...failedTwice, attempt: 1 }), code).toBe(false);
    }
  });

  it("gives the PO 2026, which has no Orientierungsprüfung, both retakes for module 5 (BRPO § 26)", () => {
    for (const slug of Object.values(PROFILES)) {
      const procedure = moduleProcedureOf(po2026(slug), "SPW-BS-5")!;
      expect(procedure, slug).toBe(examProcedureOf(po2026(slug).id));
      expect([procedure.retake.maxAttempts, retakeDeadline(procedure, "WS 2026/27")]).toEqual([3, "WS 2027/28"]);
    }
  });

  it.each([
    ["sportmanagement", "brpo2021-uni"],
    ["medien-und-kommunikation", "at-mew-ba-2019"],
    ["gesundheitsfoerderung", null],
  ])("withdraws from another programme's exam by that programme's rules (AT § 27 Abs. 5): %s", (slug, home) => {
    const catalog = po2018(slug);
    for (const { code } of catalog.modules) {
      const procedure = moduleProcedureOf(catalog, code)!;
      const imported = home !== null && !/^SPW-BS18-(?!12_)/.test(code);
      const of = imported ? generalPart(home) : examProcedureOf(catalog.id);
      expect([procedure.withdrawal, procedure.illness, procedure.noShow], code).toEqual([
        of?.withdrawal,
        of?.illness,
        of?.noShow,
      ]);
      // Friday 05.02.2027: the working day before, or the fifth before.
      expect(withdrawalDeadline(procedure, "2027-02-05", "written"), code).toBe(imported ? "2027-02-04" : "2027-01-29");
    }
  });

  it("has the institute's first Erasmus+ round in July of the 2nd semester, in both", () => {
    for (const { id } of [...Object.values(PROFILES).map(po2026), ...slugs.map(po2018)])
      expect(studyRulesOf(id)?.abroadApplication, id).toMatchObject({ studySemester: 2, months: [7] });
  });

  it("names the no-fault exception to the 12th semester in both (AT 2018 § 10a S. 3, BT 2026 § 14 S. 2)", () => {
    for (const { id } of [...Object.values(PROFILES).map(po2026), ...slugs.map(po2018)])
      expect(studyRulesOf(id)?.allExamsBy?.wording, id).toBe(
        "später, wer die Fristüberschreitung nicht zu vertreten hat",
      );
  });
});

describe("B.Sc. Sportwissenschaft: asking for the PO 2026 (BT 2026 § 17 S. 4)", () => {
  const change = (catalog: ReturnType<typeof po2026>, studyStart: string, today: string) =>
    studyProgress(studyData({ catalog, profile: profile({ studyStart, track: "standard" }) }), today).milestones.find(
      (m) => m.kind === "poChange",
    );

  it.each(Object.keys(plans2018))("is a step of every PO 2018 student until its last day, then gone: %s", (slug) => {
    // The 3rd semester, and one past the regular study time.
    for (const start of ["WS 2025/26", "WS 2021/22"]) {
      for (const today of ["2027-01-02", "2027-03-31"])
        expect(change(po2018(slug), start, today), `${start}, ${today}`).toMatchObject({
          date: "2027-03-31",
          done: null,
          past: false,
        });
      expect(change(po2018(slug), start, "2027-04-01"), start).toBeUndefined();
    }
  });

  it.each(Object.values(PROFILES))("is none of a PO 2026 student's: %s", (slug) => {
    expect(change(po2026(slug), "WS 2026/27", "2027-01-02")).toBeUndefined();
  });
});

describe("B.Sc. Sportwissenschaft mit dem Profil Sportmanagement: a slot the ordinance puts in a winter", () => {
  it.each([po2026, po2018])("names the one term both of its modules run in", (po) => {
    const catalog = po("sportmanagement");
    const block = catalog.rules.standard?.blocks.find(({ id }) => id === "accounting");
    expect(block?.name).toContain("(nur im Sommer)");
    for (const code of ["B130", "B200"])
      expect(catalog.modules.find((module) => module.code === code)?.offered, code).toEqual(["summer"]);
  });
});

describe("B.Sc. Sportwissenschaft in the programme picker", () => {
  it.each(Object.entries(PROFILES))("is found by its Profil: %s", (name, slug) => {
    const listed = `B.Sc. Sportwissenschaft mit dem Profil ${name}`;
    const hit = searchProgrammes(name).hits.find((programme) => programme.name === listed);
    expect(hit?.inApp).toBe(`bsc-sportwissenschaft-${slug}-po2026`);
    // Coaching im Sport came with the PO 2026; the other three have both POs behind the one entry.
    const ids = PROGRAMMES.map((programme) => programme.id).filter((id) => listedProgrammeOf(id)?.name === listed);
    const years = slug === "coaching-im-sport" ? ["2026"] : ["2026", "2018"];
    expect(ids).toEqual(years.map((year) => `bsc-sportwissenschaft-${slug}-po${year}`));
  });
});

describe("B.Sc. Sportwissenschaft module codes", () => {
  it("are codes of the app, but count in a title only in the student's own catalog", () => {
    expect(isModuleCode("SPW-BS-11_Ges 1")).toBe(true);
    expect(isModuleCode("SPW-BS-11_Ges 6")).toBe(false);
    expect(moduleCodeInText("Übung SPW-BS-11_Ges 1")).toBeNull();
  });
});
