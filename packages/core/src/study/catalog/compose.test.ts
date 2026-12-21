/**
 * Composing a degree from its parts, with invented part catalogs: the tracks a frame allows and their names, prefixed block ids,
 * modules once, ECTS and the Orientierungsprüfung per part, and the Gesamtnote in two steps worked out by hand.
 */
import { describe, expect, it } from "vitest";
import { agentProgress } from "../../agent/progress";
import type { ModuleState } from "../plan/status";
import { catalogIssues } from "../rules/check";
import { ectsSummary } from "../rules/ects";
import { overallGrade } from "../rules/grade";
import { targetOutlook } from "../rules/targetOutlook";
import type { CatalogPart, ModuleFacts, OrientationRule, ProgrammeCatalog, TrackRules } from "../rules/types";
import { profile, studyData } from "../testFixtures";
import { studyProgress } from "../view/progress";
import { composedCatalog } from "./compose";
import { BED_2015 } from "./frames/lehramt";
import { KRPO_2021 } from "./frames/krpo2021";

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

function catalog(id: string, part: Omit<CatalogPart, "sources">, modules: ModuleFacts[], rules: Record<string, TrackRules>, tracks: Record<string, string>): ProgrammeCatalog {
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
    modelPlan: blocks.map((block) => ({ kind: "block" as const, studySemester: 1, ects: block.ects.max, blocks: [block.id] })),
    ...rest,
  };
};
const compulsory = (id: string, codes: string[], ects: number) => ({ id, name: id, ects: { min: ects, max: ects }, pool: { kind: "modules" as const, codes } });

/** A Lehramt subject of 81 CP in two modules, with its own 6-CP Bachelorarbeit where it carries it. */
function subject(id: string, key: string, name: string, codes: [string, string, string]): ProgrammeCatalog {
  const [a, b, thesis] = codes;
  const core = compulsory("core", [a, b], 81);
  return catalog(id, { frame: "bed2015", role: "subject", subject: key, name }, [module(a, 45), module(b, 36), module(thesis, 6)], {
    withoutThesis: track([core]),
    withThesis: track([core, compulsory("thesis", [thesis], 6)], { thesis }),
  }, { withoutThesis: "Bachelorarbeit in einem anderen Fach", withThesis: `Bachelorarbeit in ${name}` });
}

const englisch = subject("bed-englisch-test", "englisch", "Englisch", ["EN1", "EN2", "ENBA"]);
const deutsch = subject("bed-deutsch-test", "deutsch", "Deutsch", ["DE1", "DE2", "DEBA"]);
const biwi = catalog("bed-biwi-test", { frame: "bed2015", role: "education", subject: "bildungswissenschaften", name: "Bildungswissenschaften" }, [module("BW1", 12)], {
  standard: track([compulsory("core", ["BW1"], 12)]),
}, { standard: "Bildungswissenschaften" });

/** A Hauptfach of 120 CP: 87 graded, its thesis inside the Fachnote, 21 CP of überfachliche Kompetenzen outside it. */
const hf = catalog("hf-test", { frame: "krpo2021", role: "major", subject: "hauptfach", name: "Hauptfach" }, [module("H1", 54), module("H2", 27), module("SHARED", 6), module("HBA", 12)], {
  standard: track(
    [compulsory("core", ["H1", "H2", "SHARED"], 87), compulsory("thesis", ["HBA"], 12), { id: "keySkills", name: "ÜK", ects: { min: 21, max: 21 }, pool: { kind: "own" } }],
    { thesis: "HBA", grade: { groups: [{ blocks: ["core", "thesis"], weight: 1 }], weighting: "share" }, orientation: { modules: ["H1"], requiredEcts: 54, deadlineStudySemester: 2 } },
  ),
}, { standard: "Hauptfach" });
const hfCatalog = { ...hf, grades: { ...GRADES, decimals: 2 } };

const nf = catalog("nf-test", { frame: "krpo2021", role: "minor", subject: "nebenfach", name: "Nebenfach" }, [module("N1", 30), module("N2", 24), module("SHARED", 6)], {
  standard: track([compulsory("core", ["N1", "N2", "SHARED"], 60)], { orientation: { modules: ["N1"], requiredEcts: 30, deadlineStudySemester: 4 } }),
}, { standard: "Nebenfach" });
const nfCatalog = { ...nf, grades: { ...GRADES, decimals: 2 } };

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
    expect(rules.blocks.map((b) => b.id)).toEqual(["core", "bed-deutsch-test:core", "bed-deutsch-test:thesis", "bed-biwi-test:core"]);
    expect(rules.thesis).toBe("DEBA");
  });

  it("weighs the subjects 43 % each, the Bildungswissenschaften 9 % and the thesis 5 %, cutting every step to one decimal", () => {
    const states = [passed("EN1", 1.3), passed("EN2", 2), passed("DE1", 2.7), passed("DE2", 3), passed("BW1", 1.7), passed("ENBA", 1)];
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

  it("gives a subject's thesis group no share once the frame weighs the thesis apart, so its other groups keep the subject's", () => {
    // A subject that grades its thesis in a group of its own: without the thesis, its Fachnote is its core's alone.
    const rules = englisch.rules.withThesis as TrackRules;
    const grouped = { ...englisch, rules: { ...englisch.rules, withThesis: { ...rules, grade: { groups: [{ blocks: ["core"], weight: 0.8 }, { blocks: ["thesis"], weight: 0.2 }] } } } };
    const both = composedCatalog(BED_2015, [grouped, deutsch, biwi], []);
    const states = [passed("EN1", 1.3), passed("DE1", 2.7), passed("BW1", 1.7)];
    const choice = "withThesis+withoutThesis";
    expect(both.rules[choice]?.grade.groups[1]).toEqual({ blocks: [], weight: 0 });
    expect(targetOutlook(both, states, choice, 2)).toEqual(targetOutlook(degree, states, choice, 2));
    expect(overallGrade(both, states, choice).grade).toBe(overallGrade(degree, states, choice).grade);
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

describe("a Kombinationsstudiengang", () => {
  const degree = composedCatalog(KRPO_2021, [hfCatalog, nfCatalog], []);
  const rules = degree.rules.standard as TrackRules;

  it("has one track and counts a module both parts list once, in the Hauptfach", () => {
    expect(degree.tracks).toEqual([{ id: "standard", name: "Hauptfach" }]);
    expect(degree.modules.filter((m) => m.code === "SHARED")).toHaveLength(1);
    expect(rules.totalEcts).toBe(180);
    expect(catalogIssues(degree)).toEqual([]);
  });

  it("weighs the Hauptfach by its CP less the überfachliche Kompetenzen, 99 : 60", () => {
    expect(rules.grade.parts?.map((p) => p.weight)).toEqual([99, 60]);
    const states = [passed("H1", 1.7), passed("H2", 2.3), passed("HBA", 1.3), passed("N1", 2.3), passed("N2", 1.7), passed("SHARED", 1.7)];
    const grade = overallGrade(degree, states, "standard");
    // Hauptfach (54 × 1,7 + 27 × 2,3 + 6 × 1,7 + 12 × 1,3) / 99 = 1,815 → 1,81; Nebenfach without SHARED, which counts in the
    // Hauptfach that lists it first: (30 × 2,3 + 24 × 1,7) / 54 = 2,033 → 2,03; (99 × 1,81 + 60 × 2,03) / 159 = 1,893 → 1,8.
    expect(grade.parts?.map((p) => p.mean)).toEqual([1.81, 2.03]);
    expect(grade.grade).toBe(1.8);
  });

  it("gives each part its ECTS and its own Orientierungsprüfung by its own deadline", () => {
    const data = studyData({ catalog: degree, profile: profile({ track: "standard" }), modules: [passed("H1", 1.7)] });
    const ects = ectsSummary(data, "2027-03-01");
    expect(ects.parts?.map((p) => [p.earned, p.total, p.orientation?.met])).toEqual([
      [54, 120, true],
      [0, 60, false],
    ]);
    expect(ects.orientation).toMatchObject({ met: false, required: 84, ects: 54 });
    const progress = studyProgress(data, "2027-03-01");
    const orientation = progress.milestones.filter((m) => m.kind === "orientation");
    expect(orientation.map((m) => [m.part, m.studySemester, m.done])).toEqual([
      [0, 2, true],
      [1, 4, false],
    ]);
  });

  it("keeps each part's kind: module deadlines of a Hauptfach's BT stay apart from the Nebenfach's Orientierungsprüfung", () => {
    const rules = hf.rules.standard as TrackRules;
    const deadlines = { ...hf, rules: { standard: { ...rules, orientation: { ...(rules.orientation as OrientationRule), kind: "moduleDeadline" as const } } } };
    const mixed = composedCatalog(KRPO_2021, [deadlines, nf], []);
    expect(mixed.rules.standard?.orientation?.kind).toBe("moduleDeadline");
    const ects = ectsSummary(studyData({ catalog: mixed, profile: profile({ track: "standard" }), modules: [] }), "2027-03-01");
    expect(ects.parts?.map((p) => p.orientation?.kind)).toEqual(["moduleDeadline", "orientationExam"]);
    // Together they are no Orientierungsprüfung; a degree whose parts both have one is.
    expect(ects.orientation?.kind).toBe("moduleDeadline");
    expect(composedCatalog(KRPO_2021, [hf, nf], []).rules.standard?.orientation?.kind).toBeUndefined();
    // An assistant reads the Hauptfach's step as Fristmodule and the Nebenfach's as an Orientierungsprüfung.
    const data = studyData({ catalog: mixed, profile: profile({ track: "standard" }), modules: [] });
    const steps = agentProgress(data, "2027-03-01").milestones.map((m) => m.kind).filter((kind) => kind === "orientation" || kind === "moduleDeadlines");
    expect(steps).toEqual(["moduleDeadlines", "orientation"]);
    const single = studyData({ catalog: deadlines, profile: profile({ track: "standard" }), modules: [] });
    expect(agentProgress(single, "2027-03-01").milestones.map((m) => m.kind)).toContain("moduleDeadlines");
    expect(agentProgress(single, "2027-03-01").milestones.map((m) => m.kind)).not.toContain("orientation");
  });

  it("keeps a part's own orientation groups in the degree's rule, not one group of all its modules", () => {
    const rules = hf.rules.standard as TrackRules;
    const groups = [
      { modules: ["H1"], requiredEcts: 27 },
      { modules: ["H2"], requiredEcts: 27 },
    ];
    const grouped = { ...hf, rules: { standard: { ...rules, orientation: { modules: ["H1", "H2"], requiredEcts: 54, deadlineStudySemester: 2, groups } } } };
    const degree = composedCatalog(KRPO_2021, [grouped, nf], []);
    expect(degree.rules.standard?.orientation?.groups).toEqual([...groups, { modules: ["N1"], requiredEcts: 30 }]);
    expect(catalogIssues(degree)).toEqual([]);
  });
});
