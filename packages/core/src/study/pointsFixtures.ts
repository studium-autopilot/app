/**
 * Two invented part catalogs for the juristische Punkte (docs/study-model.md › Grade scales): a Hauptfach in German grades and a
 * Nebenfach in Punkten, for tests of a points part on its own and in a degree.
 */
import type { ModuleFacts, ProgrammeCatalog, TrackRules } from "./rules/types";
import { catalog as wiwi, POINTS } from "./testFixtures";

const module = (code: string, ects: number): ModuleFacts => ({
  code,
  title: code,
  titleEn: code,
  ects,
  graded: true,
  areas: [],
  recommendedSemester: 1,
  offered: ["winter"],
  languages: ["de"],
  assessment: "Klausur",
  countsTowardDegree: true,
});
const compulsory = (id: string, codes: string[], ects: number) => ({
  id,
  name: id,
  ects: { min: ects, max: ects },
  pool: { kind: "modules" as const, codes },
});
const track = (blocks: TrackRules["blocks"], grade: TrackRules["grade"], thesis?: string): TrackRules => ({
  totalEcts: blocks.reduce((sum, block) => sum + block.ects.max, 0),
  regularStudySemesters: 6,
  maxStudySemesters: 10,
  additionalMaxEcts: null,
  blocks,
  sums: [],
  grade,
  modelPlan: blocks.map((b) => ({ kind: "block" as const, studySemester: 1, ects: b.ects.max, blocks: [b.id] })),
  ...(thesis ? { thesis } : {}),
});
const base = (
  id: string,
  part: ProgrammeCatalog["part"],
  modules: ModuleFacts[],
  rules: TrackRules,
  grades: ProgrammeCatalog["grades"],
): ProgrammeCatalog => ({
  id,
  programme: id,
  university: "Universität Tübingen",
  department: "erfunden",
  faculty: "jura",
  ...(part !== undefined ? { part } : {}),
  sources: [],
  modules,
  areas: [],
  tracks: [{ id: "standard", name: id }],
  undecidedTrack: "standard",
  rules: { standard: rules },
  grades,
  gaps: [],
  unchecked: [],
});
const SOURCES = [{ doc: "Erfunden", kind: "ordinance" as const }];

/** A Hauptfach of 120 CP: 99 graded with the thesis, 21 CP überfachliche Kompetenzen; German grades, Fachnote two decimals. */
export const HF_GERMAN = base(
  "hf-test",
  { frame: "krpo2021", role: "major", subject: "hauptfach", name: "Hauptfach", sources: SOURCES },
  [module("H1", 54), module("H2", 33), module("HBA", 12)],
  track(
    [
      compulsory("core", ["H1", "H2"], 87),
      compulsory("thesis", ["HBA"], 12),
      { id: "keySkills", name: "ÜK", ects: { min: 21, max: 21 }, pool: { kind: "own" } },
    ],
    { groups: [{ blocks: ["core", "thesis"], weight: 1 }] },
    "HBA",
  ),
  { ...wiwi.grades, decimals: 2 },
);

/** A Nebenfach of 60 CP in Punkten: J1 20 CP, J2 40 CP, its Fachnote their CP-weighted mean, two decimals, cut. */
export const NF_POINTS = base(
  "nf-punkte-test",
  { frame: "krpo2021", role: "minor", subject: "jura", name: "Jura", sources: SOURCES },
  [module("J1", 20), module("J2", 40)],
  track([compulsory("core", ["J1", "J2"], 60)], { groups: [{ blocks: ["core"], weight: 1 }] }),
  POINTS,
);
