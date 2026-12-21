/**
 * The eval's students with grades in juristischen Punkten: a Nebenfach Rechtswissenschaft on its own, and one beside a Hauptfach
 * in German grades. Invented catalogs (`pointsFixtures`, renamed so an assistant reads real-looking names) and invented grades,
 * put through the app's own snapshot builders, so the world shows what an app of this checkout would upload.
 */
import type { AgentSnapshot } from "@studium-autopilot/core";
import { agentModules, agentProfile, agentProgress } from "../../../packages/core/src/agent/progress";
import { composedCatalog } from "../../../packages/core/src/study/catalog/compose";
import { KRPO_2021 } from "../../../packages/core/src/study/catalog/frames/krpo2021";
import type { ModuleState } from "../../../packages/core/src/study/plan/status";
import { HF_GERMAN, NF_POINTS } from "../../../packages/core/src/study/pointsFixtures";
import type { ProgrammeCatalog } from "../../../packages/core/src/study/rules/types";
import { profile, studyData } from "../../../packages/core/src/study/testFixtures";
import { berlinToday } from "../../../packages/core/src/time/berlin";

const BLOCKS: Record<string, string> = {
  core: "Pflichtbereich",
  thesis: "Bachelorarbeit",
  keySkills: "Überfachliche Kompetenzen",
};

const named = (
  catalog: ProgrammeCatalog,
  programme: string,
  part: string,
  titles: Record<string, string>,
): ProgrammeCatalog => ({
  ...catalog,
  programme,
  ...(catalog.part ? { part: { ...catalog.part, name: part } } : {}),
  tracks: catalog.tracks.map((track) => ({ ...track, name: programme })),
  rules: Object.fromEntries(
    Object.entries(catalog.rules).map(([id, rules]) => [
      id,
      { ...rules, blocks: rules.blocks.map((block) => ({ ...block, name: BLOCKS[block.id] ?? block.name })) },
    ]),
  ),
  modules: catalog.modules.map((module) => ({ ...module, title: titles[module.code] ?? module.title })),
});

const LAW = named(NF_POINTS, "Nebenfach Rechtswissenschaft (Bachelor)", "Rechtswissenschaft", {
  J1: "Grundlagen des Zivilrechts",
  J2: "Öffentliches Recht",
});
const EKW = named(HF_GERMAN, "B.A. Empirische Kulturwissenschaft", "Empirische Kulturwissenschaft", {
  H1: "Einführung in die Empirische Kulturwissenschaft",
  H2: "Methoden der Kulturanalyse",
  HBA: "Bachelorarbeit",
});

const passed = (code: string, grade: number): ModuleState => ({ code, status: "passed", grade });
/** Rechtswissenschaft: 11,5 and 7 Punkte, a Fachnote of 8,50 Punkte (20 and 40 CP). */
const LAW_GRADES = [passed("J1", 11.5), passed("J2", 7)];

export type PointsWorld = "pointsMinor" | "pointsDegree";

/** The demo snapshot with the study part of a student in Punkten: the minor on its own, or EKW (1,3 and 1,0; Fachnote 1,18) with it. */
export function withPointsStudy(demo: AgentSnapshot, world: PointsWorld, now: number): AgentSnapshot {
  const today = berlinToday({ now: () => now });
  const study =
    world === "pointsMinor"
      ? studyData({ catalog: LAW, profile: profile({ track: "standard" }), modules: LAW_GRADES })
      : studyData({
          catalog: composedCatalog(KRPO_2021, [EKW, LAW], []),
          profile: profile({ track: "standard", targetGrade: 1.5 }),
          modules: [passed("H1", 1.3), passed("H2", 1.0), ...LAW_GRADES],
        });
  // The invented programmes aren't in the registry, which would name the default one.
  const own = agentProfile(study, today);
  const programme = world === "pointsMinor" ? { id: LAW.id, name: LAW.programme } : own.programme;
  return {
    ...demo,
    profile: { ...own, programme },
    modules: agentModules(study),
    progress: agentProgress(study, today),
  };
}
