/**
 * The eval's student in a German-scale composed B.A. degree: Hauptfach Soziologie (Fristmodule due FS 2) + Nebenfach
 * Politikwissenschaft (Orientierungsprüfung due FS 3), both with a "Fachwissenschaft" block, put through the real snapshot
 * builders (`composedCatalog`, `agentModules`, `agentProgress`).
 */
import type { AgentSnapshot } from "@studium-autopilot/core";
import { agentModules, agentProfile, agentProgress } from "../../../packages/core/src/agent/progress";
import { composedCatalog } from "../../../packages/core/src/study/catalog/compose";
import { KRPO_2021 } from "../../../packages/core/src/study/catalog/frames/krpo2021";
import type { ModuleState } from "../../../packages/core/src/study/plan/status";
import type {
  CatalogPart,
  ModuleFacts,
  OrientationRule,
  ProgrammeCatalog,
  TrackRules,
} from "../../../packages/core/src/study/rules/types";
import { profile, studyData } from "../../../packages/core/src/study/testFixtures";
import { berlinToday } from "../../../packages/core/src/time/berlin";

const module = (code: string, title: string, ects: number): ModuleFacts => ({
  code,
  title,
  titleEn: title,
  ects,
  graded: true,
  areas: [],
  recommendedSemester: 1,
  offered: ["winter", "summer"],
  languages: ["de"],
  assessment: "Klausur",
  countsTowardDegree: true,
});

const SOURCE = [{ doc: "Erfunden", kind: "ordinance" as const }];
const GRADES = { steps: [1, 1.3, 1.7, 2, 2.3, 2.7, 3, 3.3, 3.7, 4, 5], passedUpTo: 4, decimals: 2 };
const compulsory = (id: string, name: string, codes: string[], ects: number) => ({
  id,
  name,
  ects: { min: ects, max: ects },
  pool: { kind: "modules" as const, codes },
});

function partCatalog(
  id: string,
  programme: string,
  part: Omit<CatalogPart, "sources">,
  modules: ModuleFacts[],
  rules: TrackRules,
): ProgrammeCatalog {
  return {
    id,
    programme,
    university: "Universität Tübingen",
    department: "erfunden",
    faculty: "wiso",
    part: { ...part, sources: SOURCE },
    sources: [{ id: "bt", title: "BT", url: "https://example.org" }],
    modules,
    areas: [],
    tracks: [{ id: "standard", name: programme }],
    undecidedTrack: "standard",
    rules: { standard: rules },
    grades: GRADES,
    gaps: [],
    unchecked: [],
  };
}

const track = (blocks: TrackRules["blocks"], orientation: OrientationRule, thesis?: string): TrackRules => ({
  totalEcts: blocks.reduce((sum, block) => sum + block.ects.max, 0),
  regularStudySemesters: 6,
  maxStudySemesters: 10,
  additionalMaxEcts: null,
  blocks,
  sums: [],
  grade: { groups: [{ blocks: blocks.filter((b) => b.pool.kind !== "own").map((b) => b.id), weight: 1 }] },
  orientation,
  modelPlan: blocks.map((b) => ({ kind: "block" as const, studySemester: 1, ects: b.ects.max, blocks: [b.id] })),
  ...(thesis ? { thesis } : {}),
});

const SOZ = partCatalog(
  "eval-hf-soz",
  "B.A. Soziologie",
  { role: "major", subject: "soziologie", frame: "krpo2021", name: "Soziologie" },
  [
    module("SOZ-O1", "Einführung in die Soziologie", 6),
    module("SOZ-O2", "Sozialstrukturanalyse", 12),
    module("SOZ-M1", "Methoden der empirischen Sozialforschung", 24),
    module("SOZ-V1", "Soziologische Theorie", 45),
    module("SOZ-BA", "Bachelorarbeit", 12),
  ],
  track(
    [
      compulsory("core", "Fachwissenschaft", ["SOZ-O1", "SOZ-O2", "SOZ-M1", "SOZ-V1"], 87),
      compulsory("thesis", "Bachelorarbeit", ["SOZ-BA"], 12),
      { id: "keySkills", name: "Überfachliche Kompetenzen", ects: { min: 21, max: 21 }, pool: { kind: "own" } },
    ],
    { kind: "moduleDeadline", modules: ["SOZ-O1", "SOZ-O2"], requiredEcts: 18, deadlineStudySemester: 2 },
    "SOZ-BA",
  ),
);

const POL = partCatalog(
  "eval-nf-pol",
  "Nebenfach Politikwissenschaft (Bachelor)",
  { role: "minor", subject: "politik", frame: "krpo2021", name: "Politikwissenschaft" },
  [
    module("POL-O1", "Grundlagen der Politikwissenschaft", 30),
    module("POL-M1", "Vergleichende Politikwissenschaft", 12),
    module("POL-V1", "Internationale Beziehungen", 18),
  ],
  track([compulsory("core", "Fachwissenschaft", ["POL-O1", "POL-M1", "POL-V1"], 60)], {
    modules: ["POL-O1"],
    requiredEcts: 30,
    deadlineStudySemester: 3,
  }),
);

const passed = (code: string, grade: number): ModuleState => ({ code, status: "passed", grade });

/** Composed B.A. Soziologie (Fachnote 1,94, Fristmodule 6/18 due 30.09.2027) + Politikwissenschaft (Fachnote 1,3, OP 0/30 due 31.03.2028). */
export function withComposedStudy(demo: AgentSnapshot, now: number): AgentSnapshot {
  const today = berlinToday({ now: () => now });
  const study = studyData({
    catalog: composedCatalog(KRPO_2021, [SOZ, POL], []),
    profile: profile({ track: "standard", studyStart: "WS 2026/27" }),
    modules: [passed("SOZ-O1", 1.7), passed("SOZ-M1", 2.0), passed("POL-M1", 1.3)],
  });
  return {
    ...demo,
    profile: agentProfile(study, today),
    modules: agentModules(study),
    progress: agentProgress(study, today),
  };
}
