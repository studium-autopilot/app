/**
 * The parts of the programme rules EcoBA doesn't use, on an invented one-track programme: "choose one", a language block of
 * entered courses, a sum across blocks, a required area, a plain average as the grade, a module on two lists, a free elective
 * next to the areas, and an area with its own range.
 */
import { describe, expect, it } from "vitest";

import { catalogIssues } from "./check";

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
        {
          id: "compulsory",
          name: "Pflicht",
          ects: { min: 12, max: 12 },
          pool: { kind: "modules", codes: ["A100", "A110"] },
        },
        {
          id: "profile",
          name: "Profil",
          ects: { min: 6, max: 6 },
          pool: { kind: "choose", codes: ["B200", "B210"], count: 1 },
        },
        { id: "language", name: "Sprache", ects: { min: 6, max: 12 }, pool: { kind: "own" } },
        {
          id: "areas",
          name: "Schwerpunkte",
          ects: { min: 12, max: 18 },
          pool: {
            kind: "areas",
            count: { min: 2, max: 2 },
            perArea: { min: 6, max: 12 },
            required: ["x"],
            minByTag: { v: 1 },
          },
        },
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
        ...base.blocks
          .slice(2, 4)
          .map((block) =>
            block.pool.kind === "areas"
              ? { ...block, pool: { ...block.pool, ranges: { y: { min: 6, max: 6 } } } }
              : block,
          ),
        { id: "elective", name: "Wahl", ects: { min: 0, max: 12 }, pool: { kind: "any" } },
        ...base.blocks.slice(4),
      ],
    },
  },
};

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
            block.pool.kind === "areas"
              ? { ...block, pool: { ...block.pool, ranges: { q: { min: 1, max: 2 }, y: { min: 9, max: 6 } } } }
              : block,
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
    const at = (studySemester: number): ProgrammeCatalog => ({
      ...wide,
      rules: { standard: { ...rules, milestones: [{ kind: "studyAbroad", studySemester }] } },
    });
    expect(catalogIssues(at(4))).toEqual([]);
    expect(catalogIssues(at(5))).toEqual(["standard: studyAbroad: study semester 5"]);
  });

  it("checks an Orientierungsprüfung's groups against its modules and its total", () => {
    const rules = programme.rules.standard as TrackRules;
    const at = (groups: { modules: string[]; requiredEcts: number }[]): ProgrammeCatalog => ({
      ...programme,
      rules: {
        standard: {
          ...rules,
          orientation: { modules: ["A100", "A110", "B200"], requiredEcts: 12, deadlineStudySemester: 2, groups },
        },
      },
    });
    expect(
      catalogIssues(
        at([
          { modules: ["A100", "A110"], requiredEcts: 6 },
          { modules: ["B200"], requiredEcts: 6 },
        ]),
      ),
    ).toEqual([]);
    expect(
      catalogIssues(
        at([
          { modules: ["A100", "B210"], requiredEcts: 6 },
          { modules: ["B200"], requiredEcts: 12 },
        ]),
      ),
    ).toEqual([
      "standard: orientation group: B210 not among its modules",
      "standard: orientation group: its modules give 6 of 12 ECTS",
      "standard: orientation groups ask for 18 ECTS, more than the total",
    ]);
    // A100 (6 ECTS) listed twice is still 6, and a module that doesn't count toward the degree gives none.
    expect(catalogIssues(at([{ modules: ["A100", "A100"], requiredEcts: 12 }]))).toEqual([
      "standard: orientation group: its modules give 6 of 12 ECTS",
    ]);
    const notCounting = at([{ modules: ["A100", "A110"], requiredEcts: 12 }]);
    const modules = notCounting.modules.map((m) => (m.code === "A110" ? { ...m, countsTowardDegree: false } : m));
    expect(catalogIssues({ ...notCounting, modules })).toEqual([
      "standard: orientation group: its modules give 6 of 12 ECTS",
    ]);
  });
});
