/**
 * The parts of the programme rules EcoBA doesn't use, on an invented one-track programme: "choose one", a language block of
 * entered courses, a sum across blocks, a required area, a plain average as the grade, a module on two lists, a free elective
 * next to the areas, and an area with its own range.
 */
import { describe, expect, it } from "vitest";
import type { ModuleState } from "../plan/status";
import { calendar, profile } from "../testFixtures";
import { areaCheck } from "./areas";
import { catalogIssues } from "./check";
import { ectsSummary, type OwnCourse } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import { assignment, countsInChoice, inPlan } from "./track";
import type { ModuleFacts, ProgrammeCatalog, TrackRules } from "./types";

const facts = (code: string, ects: number, areas: string[] = []): ModuleFacts => ({
  code,
  title: code,
  titleEn: code,
  ects,
  graded: true,
  areas,
  recommendedSemester: 1,
  offered: ["winter"],
  languages: ["en"],
  assessment: "Klausur",
  countsTowardDegree: true,
});

const programme: ProgrammeCatalog = {
  id: "test",
  programme: "Test",
  university: "Test",
  department: "wiwi",
  faculty: "wiso",
  sources: [],
  modules: [
    facts("A100", 6),
    facts("A110", 6),
    facts("B200", 6),
    facts("B210", 6),
    facts("C300", 6, ["x"]),
    facts("C310", 6, ["y"]),
    facts("C320", 6, ["z", "y"]),
    facts("T300", 6),
  ],
  areas: [
    { id: "x", name: "X", tags: [] },
    { id: "y", name: "Y", tags: ["v"] },
    { id: "z", name: "Z", tags: ["v"] },
    { id: "es", name: "Elective", tags: [], anyModule: true },
  ],
  tracks: [{ id: "standard", name: "Standard" }],
  undecidedTrack: "standard",
  rules: {
    standard: {
      totalEcts: 48,
      regularStudySemesters: 4,
      maxStudySemesters: 6,
      additionalMaxEcts: 30,
      blocks: [
        { id: "compulsory", name: "Pflicht", ects: { min: 12, max: 12 }, pool: { kind: "modules", codes: ["A100", "A110"] } },
        { id: "profile", name: "Profil", ects: { min: 6, max: 6 }, pool: { kind: "choose", codes: ["B200", "B210"], count: 1 } },
        { id: "language", name: "Sprache", ects: { min: 6, max: 12 }, pool: { kind: "own" } },
        { id: "areas", name: "Schwerpunkte", ects: { min: 12, max: 18 }, pool: { kind: "areas", count: { min: 2, max: 2 }, perArea: { min: 6, max: 12 }, required: ["x"], minByTag: { v: 1 } } },
        { id: "thesis", name: "Arbeit", ects: { min: 6, max: 6 }, pool: { kind: "modules", codes: ["T300"] } },
      ],
      sums: [{ blocks: ["language", "areas"], min: 24, max: 24 }],
      grade: { groups: [{ blocks: ["compulsory", "profile", "language", "areas", "thesis"], weight: 1 }] },
      thesis: "T300",
      modelPlan: [],
    },
  },
  grades: { steps: [1, 1.3, 1.7, 2, 2.3, 2.7, 3, 3.3, 3.7, 4, 5], passedUpTo: 4, decimals: 1 },
  gaps: [],
  unchecked: [],
};

const module = (code: string) => programme.modules.find((m) => m.code === code) ?? facts(code, 0);
const state = (code: string, overrides: Partial<ModuleState> = {}): ModuleState => ({ code, status: "planned", ...overrides });

describe("programme rules beyond EcoBA's", () => {
  it("is a consistent catalog, and a single track counts as chosen from the start", () => {
    expect(catalogIssues(programme)).toEqual([]);
    expect(inPlan(programme, module("A100"), undefined, "open")).toBe(true);
    expect(inPlan(programme, module("B200"), undefined, "open")).toBe(false);
  });

  it("counts a choose module in its block, or in an area the student put it in", () => {
    expect(assignment(programme, module("B200"), state("B200"), "open")?.block.id).toBe("profile");
    expect(assignment(programme, module("B200"), state("B200", { countsIn: "es" }), "open")).toMatchObject({ block: { id: "areas" }, area: "es" });
  });

  it("checks the choose count, the language block and the sum across blocks", () => {
    const states = [state("B200"), state("B210"), state("C300"), state("C320")];
    const courses: OwnCourse[] = [{ id: "1", title: "Spanisch A1", ects: 6, passed: true, block: "language" }];
    const check = planCheck(programme, states, courses, "open");
    expect(check.blocks.find((b) => b.block === "profile")).toMatchObject({ ects: 12, count: { planned: 2, required: 1 }, state: "over" });
    expect(check.blocks.find((b) => b.block === "language")).toMatchObject({ ects: 6, state: "ok" });
    expect(check.sums).toEqual([{ blocks: ["language", "areas"], ects: 18, min: 24, max: 24, ok: false }]);
    expect(check.ok).toBe(false);
  });

  it("needs the required area and an area per tag", () => {
    const withoutX = areaCheck(programme, [state("C310"), state("C320", { countsIn: "z" })], "open");
    expect(withoutX?.checks).toMatchObject({ areaCount: true, requiredAreas: false, tags: true });
    const withX = areaCheck(programme, [state("C300"), state("C310")], "open");
    expect(withX?.checks).toMatchObject({ requiredAreas: true, tags: true, total: true });
    expect(withX?.ok).toBe(true);
  });

  it("caps entered courses at their block and adds their grades to a plain average", () => {
    const courses: OwnCourse[] = [
      { id: "1", title: "Spanisch A1", ects: 9, passed: true, grade: 1.0, block: "language" },
      { id: "2", title: "Spanisch A2", ects: 6, passed: true, grade: 2.0, block: "language" },
    ];
    const states = [state("A100", { status: "passed", grade: 3.0 })];
    const ects = ectsSummary({ catalog: programme, calendar, profile: profile({ track: "open" }), modules: states, courses }, "2027-03-01");
    expect(ects.courses).toEqual([{ block: "language", passed: 15, counted: 12, max: 12 }]);
    expect(ects.earned).toBe(18);
    // (6 · 3,0 + 9 · 1,0 + 6 · 2,0) / 21 = 1,857…, one decimal kept.
    expect(overallGrade(programme, states, "open", courses).grade).toBe(1.8);
  });
});

/** The programme with B210 and C300 on a second list, a free elective, a Fachbereich module D400 on no list, and Y at exactly 6. */
const base = programme.rules.standard as TrackRules;
const wide: ProgrammeCatalog = {
  ...programme,
  modules: [...programme.modules, facts("D400", 6)],
  rules: {
    standard: {
      ...base,
      totalEcts: 54,
      blocks: [
        ...base.blocks.slice(0, 2),
        { id: "extra", name: "Extra", ects: { min: 0, max: 12 }, pool: { kind: "choose", codes: ["B210", "C300"] } },
        ...base.blocks.slice(2, 4).map((block) =>
          block.pool.kind === "areas" ? { ...block, pool: { ...block.pool, ranges: { y: { min: 6, max: 6 } } } } : block,
        ),
        { id: "elective", name: "Wahl", ects: { min: 0, max: 12 }, pool: { kind: "any" } },
        ...base.blocks.slice(4),
      ],
    },
  },
};
const withoutElectiveArea: ProgrammeCatalog = { ...wide, areas: wide.areas.filter((area) => !area.anyModule) };
const factsIn = (catalog: ProgrammeCatalog, code: string) => catalog.modules.find((m) => m.code === code) ?? facts(code, 0);
const at = (catalog: ProgrammeCatalog, code: string, countsIn?: string) => {
  const found = assignment(catalog, factsIn(catalog, code), state(code, countsIn ? { countsIn } : {}), "open");
  return found ? [found.block.id, found.area] : null;
};

describe("Zählt in", () => {
  it("is a consistent catalog", () => {
    expect(catalogIssues(wide)).toEqual([]);
  });

  it("counts a module where the student put it if that block takes it, else in the first place that does", () => {
    expect(at(wide, "B210")).toEqual(["profile", undefined]);
    expect(at(wide, "B210", "extra")).toEqual(["extra", undefined]);
    expect(at(wide, "B210", "elective")).toEqual(["elective", undefined]);
    expect(at(wide, "B210", "areas")).toEqual(["areas", "es"]);
    expect(at(wide, "B210", "compulsory")).toEqual(["profile", undefined]);
    expect(at(wide, "B210", "somewhere")).toEqual(["profile", undefined]);
    expect(at(wide, "C300")).toEqual(["extra", undefined]);
    expect(at(wide, "C300", "x")).toEqual(["areas", "x"]);
  });

  it("leaves a module in an area it may not count in without an area, as one nothing takes", () => {
    expect(at(wide, "B210", "x")).toEqual(["areas", null]);
    const noElective = { ...withoutElectiveArea, rules: { standard: { ...base, blocks: base.blocks } } };
    expect(at(noElective, "D400")).toEqual(["areas", null]);
  });

  it("reaches a free elective next to the areas", () => {
    expect(at(wide, "D400")).toEqual(["areas", "es"]);
    expect(at(wide, "D400", "elective")).toEqual(["elective", undefined]);
    expect(at(withoutElectiveArea, "D400")).toEqual(["elective", undefined]);
    const check = planCheck(wide, [state("D400", { countsIn: "elective" })], [], "open");
    expect(check.blocks.find((b) => b.block === "elective")).toMatchObject({ ects: 6, state: "ok" });
  });

  it("offers every place that takes a module, in block order, with the catalog's names; nothing for a fixed module", () => {
    const choice = (catalog: ProgrammeCatalog, code: string) => countsInChoice(catalog, factsIn(catalog, code), "open");
    expect(choice(wide, "B210")).toEqual({
      default: "profile",
      options: [
        { id: "profile", name: "Profil" },
        { id: "extra", name: "Extra" },
        { id: "es", name: "Elective" },
        { id: "elective", name: "Wahl" },
      ],
    });
    expect(choice(wide, "C320")?.options.map((o) => o.id)).toEqual(["z", "y", "es", "elective"]);
    expect(choice(withoutElectiveArea, "D400")).toBeNull();
    expect(choice(wide, "A100")).toBeNull();
    expect(choice(wide, "T300")).toBeNull();
  });

  it("checks an area against its own range", () => {
    const check = areaCheck(wide, [state("C300", { countsIn: "x" }), state("C310"), state("C320", { countsIn: "y" })], "open");
    expect(check?.used.map((t) => [t.area.id, t.ects, t.range.max, t.state])).toEqual([
      ["x", 6, 12, "ok"],
      ["y", 12, 6, "outOfRange"],
    ]);
    expect(check?.checks.range).toBe(false);
  });
});

describe("catalog check", () => {
  it("finds unknown areas and reversed ranges, an area named like a block, and milestones outside the study time", () => {
    const rules = wide.rules.standard as TrackRules;
    const broken: ProgrammeCatalog = {
      ...wide,
      areas: [...wide.areas, { id: "extra", name: "Extra", tags: [] }],
      trackChoiceStudySemester: 0,
      rules: {
        standard: {
          ...rules,
          milestones: [{ kind: "studyAbroad", studySemester: 7 }],
          blocks: rules.blocks.map((block) =>
            block.pool.kind === "areas" ? { ...block, pool: { ...block.pool, ranges: { q: { min: 1, max: 2 }, y: { min: 9, max: 6 } } } } : block,
          ),
        },
      },
    };
    expect(catalogIssues(broken)).toEqual([
      "area extra is also a block id",
      "standard: areas: unknown area q",
      "standard: areas: y min above max",
      "standard: studyAbroad: study semester 7",
      "standard: track choice: study semester 0",
    ]);
  });

  it("bounds milestones by the regular study time where the ordinance sets no last study semester", () => {
    const rules = { ...(wide.rules.standard as TrackRules), maxStudySemesters: null };
    const at = (studySemester: number): ProgrammeCatalog => ({ ...wide, rules: { standard: { ...rules, milestones: [{ kind: "studyAbroad", studySemester }] } } });
    expect(catalogIssues(at(4))).toEqual([]);
    expect(catalogIssues(at(5))).toEqual(["standard: studyAbroad: study semester 5"]);
  });

  it("checks an Orientierungsprüfung's groups against its modules and its total", () => {
    const rules = programme.rules.standard as TrackRules;
    const at = (groups: { modules: string[]; requiredEcts: number }[]): ProgrammeCatalog => ({
      ...programme,
      rules: { standard: { ...rules, orientation: { modules: ["A100", "A110", "B200"], requiredEcts: 12, deadlineStudySemester: 2, groups } } },
    });
    expect(catalogIssues(at([{ modules: ["A100", "A110"], requiredEcts: 6 }, { modules: ["B200"], requiredEcts: 6 }]))).toEqual([]);
    expect(catalogIssues(at([{ modules: ["A100", "B210"], requiredEcts: 6 }, { modules: ["B200"], requiredEcts: 12 }]))).toEqual([
      "standard: orientation group: B210 not among its modules",
      "standard: orientation group: its modules give 6 of 12 ECTS",
      "standard: orientation groups ask for 18 ECTS, more than the total",
    ]);
    // A100 (6 ECTS) listed twice is still 6, and a module that doesn't count toward the degree gives none.
    expect(catalogIssues(at([{ modules: ["A100", "A100"], requiredEcts: 12 }]))).toEqual(["standard: orientation group: its modules give 6 of 12 ECTS"]);
    const notCounting = at([{ modules: ["A100", "A110"], requiredEcts: 12 }]);
    const modules = notCounting.modules.map((m) => (m.code === "A110" ? { ...m, countsTowardDegree: false } : m));
    expect(catalogIssues({ ...notCounting, modules })).toEqual(["standard: orientation group: its modules give 6 of 12 ECTS"]);
  });
});
