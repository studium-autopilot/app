/**
 * Composing a degree from its parts, with invented part catalogs: the tracks a frame allows and their names, prefixed block ids,
 * modules once, ECTS and the Orientierungsprüfung per part, and the Gesamtnote in two steps worked out by hand.
 */
import { describe, expect, it } from "vitest";
import type { ModuleState } from "../plan/status";
import { catalogIssues } from "../rules/check";
import { overallGrade } from "../rules/grade";
import { targetOutlook } from "../rules/targetOutlook";
import type { CatalogPart, ModuleFacts, ProgrammeCatalog, TrackRules } from "../rules/types";
import { composedCatalog } from "./compose";
import { BED_2015 } from "./frames/lehramt";

const module = (code: string, ects: number, graded = true): ModuleFacts => ({
  code,
  title: code,
  titleEn: code,
  ects,
  graded,
  areas: [],
  recommendedSemester: 1,
  offered: ["winter", "summer"],
  languages: ["de"],
  assessment: "Klausur",
  countsTowardDegree: true,
});

const SOURCE = [{ doc: "Erfunden", kind: "ordinance" as const }];
const GRADES = { steps: [1, 1.3, 1.7, 2, 2.3, 2.7, 3, 3.3, 3.7, 4, 5], passedUpTo: 4, decimals: 1 };

function catalog(
  id: string,
  part: Omit<CatalogPart, "sources">,
  modules: ModuleFacts[],
  rules: Record<string, TrackRules>,
  tracks: Record<string, string>,
): ProgrammeCatalog {
  return {
    id,
    programme: id,
    university: "Universität Tübingen",
    department: "erfunden",
    faculty: "phil",
    part: { ...part, sources: SOURCE },
    sources: [{ id: "bt", title: "BT", url: "https://example.org" }],
    modules,
    areas: [],
    tracks: Object.entries(tracks).map(([trackId, name]) => ({ id: trackId, name })),
    undecidedTrack: Object.keys(tracks)[0] as string,
    rules,
    grades: GRADES,
    gaps: [],
    unchecked: [],
  };
}

const track = (blocks: TrackRules["blocks"], rest: Partial<TrackRules> = {}): TrackRules => {
  const total = blocks.reduce((sum, block) => sum + block.ects.max, 0);
  return {
    totalEcts: total,
    regularStudySemesters: 6,
    maxStudySemesters: 12,
    additionalMaxEcts: 0,
    blocks,
    sums: [],
    grade: { groups: [{ blocks: ["core"], weight: 1 }] },
    modelPlan: blocks.map((block) => ({
      kind: "block" as const,
      studySemester: 1,
      ects: block.ects.max,
      blocks: [block.id],
    })),
    ...rest,
  };
};
const compulsory = (id: string, codes: string[], ects: number) => ({
  id,
  name: id,
  ects: { min: ects, max: ects },
  pool: { kind: "modules" as const, codes },
});

/** A Lehramt subject of 81 CP in two modules, with its own 6-CP Bachelorarbeit where it carries it. */
function subject(id: string, key: string, name: string, codes: [string, string, string]): ProgrammeCatalog {
  const [a, b, thesis] = codes;
  const core = compulsory("core", [a, b], 81);
  return catalog(
    id,
    { frame: "bed2015", role: "subject", subject: key, name },
    [module(a, 45), module(b, 36), module(thesis, 6)],
    {
      withoutThesis: track([core]),
      withThesis: track([core, compulsory("thesis", [thesis], 6)], { thesis }),
    },
    { withoutThesis: "Bachelorarbeit in einem anderen Fach", withThesis: `Bachelorarbeit in ${name}` },
  );
}

const englisch = subject("bed-englisch-test", "englisch", "Englisch", ["EN1", "EN2", "ENBA"]);
const deutsch = subject("bed-deutsch-test", "deutsch", "Deutsch", ["DE1", "DE2", "DEBA"]);
const biwi = catalog(
  "bed-biwi-test",
  { frame: "bed2015", role: "education", subject: "bildungswissenschaften", name: "Bildungswissenschaften" },
  [module("BW1", 12)],
  {
    standard: track([compulsory("core", ["BW1"], 12)]),
  },
  { standard: "Bildungswissenschaften" },
);

const passed = (code: string, grade: number): ModuleState => ({ code, status: "passed", grade });

describe("a Lehramt degree", () => {
  const degree = composedCatalog(BED_2015, [englisch, deutsch, biwi], []);

  it("has a track per place of the Bachelorarbeit, named for it, the first subject's while undecided", () => {
    expect(degree.id).toBe("bed2015:bed-englisch-test+bed-deutsch-test+bed-biwi-test");
    expect(degree.tracks).toEqual([
      { id: "withThesis+withoutThesis", name: "Bachelorarbeit in Englisch" },
      { id: "withoutThesis+withThesis", name: "Bachelorarbeit in Deutsch" },
    ]);
    expect(degree.undecidedTrack).toBe("withThesis+withoutThesis");
    expect(catalogIssues(degree)).toEqual([]);
  });

  it("adds up to 180 CP and keeps the first part's block ids, the others' prefixed", () => {
    const rules = degree.rules["withoutThesis+withThesis"] as TrackRules;
    expect(rules.totalEcts).toBe(180);
    expect(rules.blocks.map((b) => b.id)).toEqual([
      "core",
      "bed-deutsch-test:core",
      "bed-deutsch-test:thesis",
      "bed-biwi-test:core",
    ]);
    expect(rules.thesis).toBe("DEBA");
  });

  it("weighs the subjects 43 % each, the Bildungswissenschaften 9 % and the thesis 5 %, cutting every step to one decimal", () => {
    const states = [
      passed("EN1", 1.3),
      passed("EN2", 2),
      passed("DE1", 2.7),
      passed("DE2", 3),
      passed("BW1", 1.7),
      passed("ENBA", 1),
    ];
    const grade = overallGrade(degree, states, "withThesis+withoutThesis");
    // Englisch (45 × 1,3 + 36 × 2,0) / 81 = 1,611 → 1,6; Deutsch (45 × 2,7 + 36 × 3,0) / 81 = 2,833 → 2,8;
    // 0,43 × 1,6 + 0,43 × 2,8 + 0,09 × 1,7 + 0,05 × 1,0 = 2,095 → 2,0 (uncut Fachnoten would give 2,114 → 2,1).
    expect(grade.parts?.map((p) => [p.part, p.mean])).toEqual([
      [0, 1.6],
      [1, 2.8],
      [2, 1.7],
      ["thesis", 1],
    ]);
    expect(grade.grade).toBe(2);
    expect(grade.parts?.map((p) => p.weight)).toEqual([0.43, 0.43, 0.09, 0.05]);
  });

  it("omits a subject's thesis group once the frame weighs the thesis apart and re-normalizes remaining share weights", () => {
    // A subject that grades its thesis in a group of its own: without the thesis, its Fachnote is its core's alone.
    const rules = englisch.rules.withThesis as TrackRules;
    const grouped = {
      ...englisch,
      rules: {
        ...englisch.rules,
        withThesis: {
          ...rules,
          grade: {
            groups: [
              { blocks: ["core"], weight: 0.8 },
              { blocks: ["thesis"], weight: 0.2 },
            ],
          },
        },
      },
    };
    const both = composedCatalog(BED_2015, [grouped, deutsch, biwi], []);
    const states = [passed("EN1", 1.3), passed("DE1", 2.7), passed("BW1", 1.7)];
    const choice = "withThesis+withoutThesis";
    expect(catalogIssues(both)).toEqual([]);
    expect(both.rules[choice]?.grade.groups[0]).toEqual({ blocks: ["core"], weight: 1 });
    expect(both.rules[choice]?.grade.groups).toHaveLength(4);
    expect(targetOutlook(both, states, choice, 2)).toEqual(targetOutlook(degree, states, choice, 2));
    expect(overallGrade(both, states, choice).grade).toBe(overallGrade(degree, states, choice).grade);
  });

  it("re-normalizes multiple remaining share groups and keeps factor weights when dropping a thesis group", () => {
    const splitBlocks = [compulsory("a", ["EN1"], 45), compulsory("b", ["EN2"], 36), compulsory("thesis", ["ENBA"], 6)];
    const shareSubject: ProgrammeCatalog = {
      ...englisch,
      rules: {
        ...englisch.rules,
        withThesis: track(splitBlocks, {
          thesis: "ENBA",
          grade: {
            groups: [
              { blocks: ["a"], weight: 0.6 },
              { blocks: ["b"], weight: 0.2 },
              { blocks: ["thesis"], weight: 0.2 },
            ],
          },
        }),
      },
    };
    const shared = composedCatalog(BED_2015, [shareSubject, deutsch, biwi], []);
    expect(catalogIssues(shared)).toEqual([]);
    const [firstGroup, secondGroup] = shared.rules["withThesis+withoutThesis"]?.grade.groups ?? [];
    expect(firstGroup?.blocks).toEqual(["a"]);
    expect(firstGroup?.weight).toBeCloseTo(0.75);
    expect(secondGroup?.blocks).toEqual(["b"]);
    expect(secondGroup?.weight).toBeCloseTo(0.25);

    const factorSubject: ProgrammeCatalog = {
      ...englisch,
      rules: {
        ...englisch.rules,
        withThesis: track(splitBlocks, {
          thesis: "ENBA",
          grade: {
            weighting: "factor",
            groups: [
              { blocks: ["a"], weight: 1 },
              { blocks: ["b"], weight: 2 },
              { blocks: ["thesis"], weight: 3 },
            ],
          },
        }),
      },
    };
    const factored = composedCatalog(BED_2015, [factorSubject, deutsch, biwi], []);
    expect(catalogIssues(factored)).toEqual([]);
    expect(factored.rules["withThesis+withoutThesis"]?.grade.groups.slice(0, 2)).toEqual([
      { blocks: ["a"], weight: 1 },
      { blocks: ["b"], weight: 2 },
    ]);
  });

  it("scales the weights to the parts with grades so far", () => {
    const grade = overallGrade(degree, [passed("EN1", 1.3), passed("BW1", 2.3)], "withThesis+withoutThesis");
    // (0,43 × 1,3 + 0,09 × 2,3) / 0,52 = 1,473 → 1,4
    expect(grade.grade).toBe(1.4);
  });

  it("while a subject is missing, lets the thesis sit there, and keeps its ids once the Bildungswissenschaften come", () => {
    const alone = composedCatalog(BED_2015, [englisch], ["subject", "education"]);
    expect(alone.tracks).toEqual([
      { id: "withThesis", name: "Bachelorarbeit in Englisch" },
      { id: "withoutThesis", name: "Bachelorarbeit in einem anderen Fach" },
    ]);
    expect(alone.composition?.missing).toEqual(["subject", "education"]);
    const later = composedCatalog(BED_2015, [englisch, biwi], ["subject"]);
    expect(later.tracks.map((t) => t.id)).toEqual(["withThesis", "withoutThesis"]);
  });
});
