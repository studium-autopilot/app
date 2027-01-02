import { describe, expect, it } from "vitest";
import { bundledCatalog } from "../catalog/registry";
import { studyRulesOf } from "../regulations/registry";
import type { ProgrammeCatalog, TrackRules } from "../rules/types";
import type { SemesterName } from "../semester/semesterName";
import { profile, state, studyData } from "../testFixtures";
import { studyProgress } from "./progress";

// An invented degree of two bundled programmes whose thesis topic rounds differ: EcoBA's in June/July of the 4th study semester,
// the B.Sc. Psychologie's in November of the 5th. The composed id gives the first part's thesis rules for all.
const ecoba = bundledCatalog("ecoba-po2023");
const psychologie = bundledCatalog("bsc-psychologie-po2026");
const degree = (thesis: string): ProgrammeCatalog => ({
  ...ecoba,
  id: `krpo2021:${ecoba.id}+${psychologie.id}`,
  rules: { ...ecoba.rules, economics: { ...(ecoba.rules.economics as TrackRules), thesis } },
  composition: {
    frame: "krpo2021",
    parts: [
      { id: ecoba.id, role: "major", name: "EcoBA", department: "wiwi" },
      { id: psychologie.id, role: "minor", name: "Psychologie", department: "psychologie" },
    ],
    missing: [],
  },
});

const allocation = (catalog: ProgrammeCatalog) =>
  studyProgress(studyData({ catalog, profile: profile({ studyStart: "WS 2026/27" }) }), "2026-12-14").milestones.find(
    (m) => m.kind === "thesisAllocation",
  );

describe("the thesis topic round in a degree made of parts", () => {
  it("follows the part that holds the thesis, as the rules card does, not the first part's", () => {
    expect(studyRulesOf(degree("PSYTHES").id)?.thesis?.allocation?.studySemester).toBe(4);
    expect(allocation(degree("PSYTHES"))).toMatchObject({ studySemester: 5, months: [11], date: "2028-11-01" });
    expect(allocation(degree("BA302"))).toMatchObject({ studySemester: 4, months: [6, 7] });
  });
});

describe("when the Orientierungsprüfung was reached (B.Sc. Physik 2013: one Grundkurs and one Mathematik module)", () => {
  const physik = bundledCatalog("bsc-physik-po2013");
  const step = (...passed: readonly (readonly [string, SemesterName])[]) =>
    studyProgress(
      studyData({
        catalog: physik,
        profile: profile({ studyStart: "WS 2026/27", track: Object.keys(physik.rules)[0] ?? "" }),
        modules: passed.map(([code, semester]) =>
          state(code, { status: "passed", grade: 2, plannedSemester: semester }),
        ),
      }),
      "2027-12-01",
    ).milestones.find((m) => m.kind === "orientation");

  it("is the first semester that met the rule, whatever is passed later", () => {
    const first = [
      ["PGK1", "WS 2026/27"],
      ["MP1", "WS 2026/27"],
    ] as const;
    expect(step(...first)).toMatchObject({ done: true, reached: "2027-03-31" });
    expect(step(...first, ["PGK2", "SS 2027"])).toMatchObject({ done: true, reached: "2027-03-31" });
    expect(step(["PGK1", "WS 2026/27"], ["PGK2", "WS 2026/27"], ["MP1", "SS 2027"])).toMatchObject({
      done: true,
      reached: "2027-09-30",
    });
  });

  it("is none while both groups aren't met", () => {
    expect(step(["PGK1", "WS 2026/27"], ["PGK2", "WS 2026/27"])).toMatchObject({ done: false });
  });
});

describe("spread modules while track choice is open", () => {
  it("reads spreadParts and named modules from the undecided track's full model plan, not only shared semesters", () => {
    const module = (code: string, ects: number, recommendedSemester: number) => ({
      code,
      title: code,
      titleEn: code,
      ects,
      graded: true,
      areas: [],
      recommendedSemester,
      offered: ["winter", "summer"] as const,
      languages: ["de"] as const,
      assessment: "Klausur",
      countsTowardDegree: true,
    });
    const baseTrack = (thesisCode: string): TrackRules => ({
      totalEcts: 21,
      regularStudySemesters: 6,
      maxStudySemesters: 10,
      additionalMaxEcts: 0,
      blocks: [
        { id: "core", name: "Core", ects: { min: 9, max: 9 }, pool: { kind: "modules", codes: ["L300"] } },
        { id: "elective", name: "Wahl", ects: { min: 0, max: 12 }, pool: { kind: "any" } },
        { id: "thesis", name: "Arbeit", ects: { min: 6, max: 6 }, pool: { kind: "modules", codes: [thesisCode] } },
      ],
      sums: [],
      grade: { groups: [{ blocks: ["core", "thesis"], weight: 1 }] },
      thesis: thesisCode,
      modelPlan: [
        // FS 1..5 are shared across both tracks; FS 6 differs by thesis module.
        { kind: "block", studySemester: 4, ects: 6, blocks: ["elective"] },
        { kind: "module", studySemester: 5, ects: 3, code: "L300" },
        { kind: "module", studySemester: 6, ects: 6, code: "L300" },
        { kind: "module", studySemester: 6, ects: 6, code: "M600" },
        { kind: "module", studySemester: 6, ects: 6, code: thesisCode },
      ],
    });
    const multi: ProgrammeCatalog = {
      ...ecoba,
      modules: [module("L300", 9, 5), module("M600", 6, 6), module("TH1", 6, 6), module("TH2", 6, 6)],
      areas: [],
      tracks: [
        { id: "a", name: "Track A" },
        { id: "b", name: "Track B" },
      ],
      undecidedTrack: "a",
      rules: { a: baseTrack("TH1"), b: baseTrack("TH2") },
    };
    const progress = studyProgress(
      studyData({
        catalog: multi,
        modules: [state("M600", { status: "planned" })],
        profile: profile({ studyStart: "WS 2026/27", track: "open" }),
      }),
      "2026-12-14",
    );
    const at = (n: number) => progress.semesters.find((s) => s.entry.studySemester === n);
    // L300 is split 3 ECTS in FS 5 + 6 ECTS in FS 6 (not all 9 dumped into FS 5).
    expect(at(5)?.modules.find((m) => m.code === "L300")).toMatchObject({ ects: 3, part: true });
    expect(at(6)?.modules.find((m) => m.code === "L300")).toMatchObject({ ects: 6, part: true });
    // M600 counts in elective (compatible with FS 4's slot) but is named in FS 6 of the full plan, so it must not consume FS 4's slot.
    expect(at(4)?.open).toEqual([{ blocks: ["elective"], ects: 6 }]);
  });
});
