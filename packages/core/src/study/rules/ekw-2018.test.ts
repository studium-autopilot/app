/**
 * B.A. Empirische Kulturwissenschaft PO 2018 as Hauptfach and Nebenfach under the programme's own ordinance, with invented students:
 * a complete plan passes, a typical mistake fails, each part's Fachnote is worked out by hand at one decimal, cut (§ 9 Abs. 2 and
 * 6, § 22 Abs. 1, § 25 Abs. 4 and 6), and the Orientierungsprüfung is B 1 and B 2 (Nebenfach: B 1) by FS 3. Composed with the KRPO
 * Nebenfach BWL the degree weighs the Hauptfach twice (§ 26 Abs. 1); under an invented KRPO Hauptfach the Nebenfach counts by CP.
 */
import { describe, expect, it } from "vitest";
import hfJson from "../../../data/catalogs/hf-empirische-kulturwissenschaft-po2018.json";
import nfJson from "../../../data/catalogs/nf-empirische-kulturwissenschaft-po2018.json";
import { composedCatalog } from "../catalog/compose";
import { catalogOf } from "../catalog/degree";
import { KRPO_2021 } from "../catalog/frames/krpo2021";
import { catalogModuleInText, titleModuleCode } from "../catalog/lookup";
import type { ModuleState } from "../plan/status";
import { examProcedureOf, studyRulesOf } from "../regulations/registry";
import { calendar, profile } from "../testFixtures";
import { catalogIssues } from "./check";
import { ectsSummary } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import type { ProgrammeCatalog, TrackRules } from "./types";

const hf = hfJson as unknown as ProgrammeCatalog;
const nf = nfJson as unknown as ProgrammeCatalog;

const planned = (code: string): ModuleState => ({ code, status: "planned" });
const passed = (code: string, grade?: number): ModuleState => ({
  code,
  status: "passed",
  ...(grade !== undefined ? { grade } : {}),
});
const failing = (check: ReturnType<typeof planCheck>) =>
  check.blocks.filter((b) => b.state !== "ok").map((b) => [b.block, b.state]);
const summary = (catalog: ProgrammeCatalog, modules: readonly ModuleState[]) =>
  ectsSummary({ catalog, calendar, profile: profile({ track: "standard" }), modules, courses: [] }, "2027-03-01");
const b = (n: number) => `EKW18-B ${n}`;
const bnf = (n: number) => `EKW18-B NF ${n}`;

describe("B.A. Empirische Kulturwissenschaft Hauptfach, PO 2018", () => {
  const all = [b(1), b(2), b(3), b(4), b(5), b(12), b(6), b(10), b(15), b(13)];

  it("passes a complete plan of 120 LP: the Pflicht modules, two of B 6 to B 11, the überfachliche Kompetenzen and B 13", () => {
    const check = planCheck(hf, all.map(planned), [], "standard");
    expect(failing(check)).toEqual([]);
    expect(check.ok).toBe(true);
  });

  it("fails a plan with only one Wahlpflicht module", () => {
    const check = planCheck(hf, all.filter((code) => code !== b(10)).map(planned), [], "standard");
    expect(failing(check)).toEqual([["wahlpflicht", "under"]]);
  });

  it("weights the Bachelorarbeit 20 % and the other exams 80 % by LP, cut to one decimal; B 5 and the ÜK are ungraded (§ 25 Abs. 4)", () => {
    const grades: [string, number][] = [
      [b(1), 2.0],
      [b(2), 1.7],
      [b(3), 2.3],
      [b(4), 1.3],
      [b(6), 2.7],
      [b(10), 1.0],
      [b(12), 2.0],
    ];
    const transcript = [
      ...grades.map(([code, grade]) => passed(code, grade)),
      passed(b(5)),
      passed(b(15)),
      passed(b(13), 1.3),
    ];
    // 9 · 2,0 + 9 · 1,7 + 6 · 2,3 + 12 · 1,3 + 12 · 2,7 + 12 · 1,0 + 15 · 2,0 = 137,1; 137,1 / 75 = 1,828.
    // 0,8 · 1,828 + 0,2 · 1,3 = 1,4624 + 0,26 = 1,7224, cut to 1,7 (§ 9 Abs. 2 and 6).
    expect(overallGrade(hf, transcript, "standard").grade).toBe(1.7);
  });

  it("has an Orientierungsprüfung of B 1 and B 2 by FS 3, one retake by the next semester, and PO 2018 until 30.09.2028", () => {
    expect(summary(hf, [passed(b(1), 2.0)]).orientation).toMatchObject({ ects: 9, required: 18, met: false });
    expect(summary(hf, [passed(b(1), 2.0), passed(b(2), 1.7)]).orientation).toMatchObject({ ects: 18, met: true });
    expect(examProcedureOf("hf-empirische-kulturwissenschaft-po2018")).toMatchObject({
      id: "ekw-ba2018",
      withdrawal: { writtenWorkingDays: 1, oralWorkingDays: 3 },
      retake: { maxAttempts: 2, withinSemesters: [1] },
      passing: { averageDecimals: 1, averageCut: true },
      inspection: { withinWeeks: null },
    });
    expect(studyRulesOf("hf-empirische-kulturwissenschaft-po2018")?.po).toMatchObject({
      name: "PO 2018",
      until: "2028-09-30",
    });
  });
});

describe("B.A. Empirische Kulturwissenschaft Nebenfach, PO 2018 (study plan of 2019)", () => {
  const modules = [b(1), b(3), bnf(1), bnf(2), bnf(3), b(6)];

  it("passes a complete plan: the four Pflicht modules and two Wahlpflicht modules, B 6 from the Hauptfach among them", () => {
    const check = planCheck(nf, modules.map(planned), [], "standard");
    expect(failing(check)).toEqual([]);
    expect(check.ok).toBe(true);
  });

  it("fails a plan with a third Wahlpflicht module", () => {
    expect(failing(planCheck(nf, [...modules, b(4)].map(planned), [], "standard"))).toEqual([["wahlpflicht", "over"]]);
  });

  it("takes the LP-weighted mean of all its modules, cut to one decimal (§ 25 Abs. 6)", () => {
    const grades: [string, number][] = [
      [b(1), 2.0],
      [b(3), 2.3],
      [bnf(1), 1.7],
      [bnf(2), 2.7],
      [bnf(3), 1.3],
      [b(6), 3.0],
    ];
    // 9 · 2,0 + 6 · 2,3 + 9 · 1,7 + 12 · 2,7 + 12 · 1,3 + 12 · 3,0 = 131,1; 131,1 / 60 = 2,185, cut to 2,1.
    expect(
      overallGrade(
        nf,
        grades.map(([code, grade]) => passed(code, grade)),
        "standard",
      ).grade,
    ).toBe(2.1);
  });

  it("has an Orientierungsprüfung of B 1 and the same exam rules", () => {
    expect(summary(nf, [passed(b(1), 2.3)]).orientation).toMatchObject({ ects: 9, required: 9, met: true });
    expect(examProcedureOf("nf-empirische-kulturwissenschaft-po2018")?.id).toBe("ekw-ba2018");
  });
});

describe("B.A. with Hauptfach EKW PO 2018 and Nebenfach BWL (frame ekw2018 with a KRPO Nebenfach)", () => {
  const degree = catalogOf({
    programme: "hf-empirische-kulturwissenschaft-po2018",
    parts: ["hf-empirische-kulturwissenschaft-po2018", "nf-bwl-po2023"],
  });

  it("composes into one 180-LP degree whose Hauptfach weighs twice the Nebenfach (§ 26 Abs. 1)", () => {
    expect(degree.id).toBe("ekw2018:hf-empirische-kulturwissenschaft-po2018+nf-bwl-po2023");
    const rules = degree.rules.standard as TrackRules;
    expect(rules.totalEcts).toBe(180);
    expect(rules.grade.parts?.map((p) => p.weight)).toEqual([2, 1]);
    expect(catalogIssues(degree)).toEqual([]);
  });

  it("forms the Gesamtnote from both Fachnoten, cut to one decimal", () => {
    const transcript = [
      passed(b(1), 2.0),
      passed(b(2), 1.7),
      passed(b(13), 1.3),
      passed("B110", 2.3),
      passed("S100", 1.7),
    ];
    const grade = overallGrade(degree, transcript, "standard");
    // Hauptfach: (9 · 2,0 + 9 · 1,7) / 18 = 1,85; 0,8 · 1,85 + 0,2 · 1,3 = 1,74 → 1,7.
    // Nebenfach BWL: (6 · 2,3 + 6 · 1,7) / 12 = 2,00. (2 · 1,7 + 1 · 2,00) / 3 = 1,8.
    expect(grade.parts?.map((p) => p.mean)).toEqual([1.7, 2]);
    expect(grade.grade).toBe(1.8);
  });
});

/** An invented KRPO 2021 Hauptfach of 120 CP: 87 CP of subject modules, a 12-CP thesis and 21 CP of überfachliche Kompetenzen. */
const krpoHf: ProgrammeCatalog = {
  ...hf,
  id: "hf-erfunden-po2021",
  programme: "B.A. Erfunden",
  department: "erfunden",
  part: {
    frame: "krpo2021",
    role: "major",
    subject: "erfunden",
    name: "Erfunden",
    sources: [{ doc: "Erfunden", kind: "ordinance" }],
  },
  modules: [
    { ...hf.modules[0]!, code: "HF-A", title: "HF-A", titleEn: "HF-A", ects: 87, graded: true },
    { ...hf.modules[0]!, code: "HF-BA", title: "HF-BA", titleEn: "HF-BA", ects: 12, graded: true },
    { ...hf.modules[0]!, code: "HF-UK", title: "HF-UK", titleEn: "HF-UK", ects: 21, graded: false },
  ],
  grades: { ...hf.grades, decimals: 2 },
  tracks: [{ id: "standard", name: "Hauptfach" }],
  undecidedTrack: "standard",
  rules: {
    standard: {
      totalEcts: 120,
      regularStudySemesters: 6,
      maxStudySemesters: null,
      additionalMaxEcts: 0,
      blocks: [
        { id: "core", name: "Pflicht", ects: { min: 87, max: 87 }, pool: { kind: "modules", codes: ["HF-A"] } },
        {
          id: "keySkills",
          name: "Überfachliche berufsfeldorientierte Kompetenzen",
          ects: { min: 21, max: 21 },
          pool: { kind: "own", module: "HF-UK" },
        },
        { id: "abschluss", name: "Abschluss", ects: { min: 12, max: 12 }, pool: { kind: "modules", codes: ["HF-BA"] } },
      ],
      sums: [],
      grade: { groups: [{ blocks: ["core", "abschluss"], weight: 1 }] },
      thesis: "HF-BA",
      modelPlan: [
        { kind: "module", studySemester: 1, ects: 87, code: "HF-A" },
        { kind: "module", studySemester: 6, ects: 12, code: "HF-BA" },
        { kind: "block", studySemester: 1, ects: 21, blocks: ["keySkills"] },
      ],
    },
  },
  gaps: [],
  unchecked: [],
};

describe("B.A. with an invented KRPO Hauptfach and Nebenfach EKW PO 2018 (frame krpo2021 with an ekw2018 Nebenfach)", () => {
  const degree = composedCatalog(KRPO_2021, [krpoHf, nf], []);

  it("weighs the Fachnoten by CP, 99 : 60, the Nebenfach's at its own one decimal (KRPO § 35 Abs. 2)", () => {
    const rules = degree.rules.standard as TrackRules;
    expect(rules.totalEcts).toBe(180);
    expect(rules.grade.parts?.map((p) => p.weight)).toEqual([99, 60]);
    expect(catalogIssues(degree)).toEqual([]);
    const transcript = [passed("HF-A", 2.0), passed("HF-BA", 1.3), passed(b(1), 2.0), passed(b(3), 2.3)];
    const grade = overallGrade(degree, transcript, "standard");
    // Hauptfach (87 · 2,0 + 12 · 1,3) / 99 = 189,6 / 99 = 1,915… → 1,91; Nebenfach EKW (9 · 2,0 + 6 · 2,3) / 15 = 2,12 → 2,1.
    // (99 · 1,91 + 60 · 2,1) / 159 = 315,09 / 159 = 1,981… → 1,9.
    expect(grade.parts?.map((p) => p.mean)).toEqual([1.91, 2.1]);
    expect(grade.grade).toBe(1.9);
  });
});

describe("course titles of a PO 2018 student", () => {
  const degree = catalogOf({
    programme: "hf-empirische-kulturwissenschaft-po2018",
    parts: ["hf-empirische-kulturwissenschaft-po2018", "nf-bwl-po2023"],
  });

  it("finds the module by the number its handbook prints (codePrefix EKW18-), and a PO 2025 student's own module", () => {
    expect(catalogModuleInText(degree, "B 1 Einführung in die EKW (Vorlesung)")?.code).toBe("EKW18-B 1");
    expect(titleModuleCode(degree, "Region: Exkursionsseminar (B 6)")).toBe("EKW18-B 6");
    expect(catalogModuleInText(degree, "B 13 Angeleitete BA-Studiengruppe")?.code).toBe("EKW18-B 13");
    const po2025 = catalogOf({
      programme: "hf-empirische-kulturwissenschaft-po2025",
      parts: ["hf-empirische-kulturwissenschaft-po2025"],
    });
    expect(titleModuleCode(po2025, "B 1 Einführung in die EKW (Vorlesung)")).toBe("EKW-B 1");
    // A PO 2025 code in a title is that module, never the PO 2018 student's own B 1 inside it.
    expect(catalogModuleInText(degree, "EKW-B 1 Grundlagen der Empirischen Kulturwissenschaft I")).toBeNull();
    expect(titleModuleCode(degree, "EKW-B 1 Grundlagen der Empirischen Kulturwissenschaft I")).toBe("EKW-B 1");
  });

  it("finds a Nebenfach module by B NF and its number, under a KRPO Hauptfach too", () => {
    const minor = composedCatalog(KRPO_2021, [krpoHf, nf], []);
    expect(catalogModuleInText(minor, "B NF 3 Methodische Zugänge der EKW")?.code).toBe("EKW18-B NF 3");
    expect(catalogModuleInText(minor, "Vorlesung Kulturgeschichte (B 3)")?.code).toBe("EKW18-B 3");
  });
});

describe("B.A. Empirische Kulturwissenschaft PO 2018, recommended semesters", () => {
  // The study plans (§ 18: Hauptfach "3 bis 6", Nebenfach "ab 3") offer B 4, B 10, B 11 and B NF 4 in the summer only, so a
  // student who starts in the winter takes them in the fourth semester at the earliest.
  it("recommends a module offered once a year in a semester of that term, for a winter start", () => {
    for (const catalog of [hf, nf]) {
      for (const module of catalog.modules) {
        if (module.offered.length !== 1) continue;
        expect([module.code, module.recommendedSemester % 2 === 1 ? "winter" : "summer"], catalog.id).toEqual([
          module.code,
          module.offered[0],
        ]);
      }
    }
  });
});
