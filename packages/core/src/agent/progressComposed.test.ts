/**
 * Agent snapshot progress for composed multi-part degrees: per-part Fachnoten with weights on German-scale degrees, per-part
 * orientation entries (including mixed Orientierungsprüfung and Fristmodule), named part milestones, and part-qualified duplicate
 * block names in `ects.blocks` and `module.countsIn`.
 */
import { describe, expect, it } from "vitest";
import { composedCatalog } from "../study/catalog/compose";
import { catalogOf } from "../study/catalog/degree";
import { KRPO_2021 } from "../study/catalog/frames/krpo2021";
import type { ModuleState } from "../study/plan/status";
import type { CatalogPart, ModuleFacts, OrientationRule, ProgrammeCatalog, TrackRules } from "../study/rules/types";
import { clockAt, profile, studyData } from "../study/testFixtures";
import { agentSnapshot } from "./build";
import { parseAgentSnapshot } from "./parse";
import { agentModules, agentProgress } from "./progress";
import type { AgentSnapshot } from "./types";

const module = (code: string, ects: number): ModuleFacts => ({
  code,
  title: code,
  titleEn: code,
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
  part: Omit<CatalogPart, "sources">,
  modules: ModuleFacts[],
  rules: TrackRules,
): ProgrammeCatalog {
  return {
    id,
    programme: part.name,
    university: "Universität Tübingen",
    department: "erfunden",
    faculty: "phil",
    part: { ...part, sources: SOURCE },
    sources: [{ id: "bt", title: "BT", url: "https://example.org" }],
    modules,
    areas: [],
    tracks: [{ id: "standard", name: part.name }],
    undecidedTrack: "standard",
    rules: { standard: rules },
    grades: GRADES,
    gaps: [],
    unchecked: [],
  };
}

const track = (
  blocks: TrackRules["blocks"],
  orientation: OrientationRule,
  extra: Partial<TrackRules> = {},
): TrackRules => ({
  totalEcts: blocks.reduce((sum, block) => sum + block.ects.max, 0),
  regularStudySemesters: 6,
  maxStudySemesters: 10,
  additionalMaxEcts: null,
  blocks,
  sums: [],
  grade: { groups: [{ blocks: blocks.filter((b) => b.pool.kind !== "own").map((b) => b.id), weight: 1 }] },
  orientation,
  modelPlan: blocks.map((b) => ({ kind: "block" as const, studySemester: 1, ects: b.ects.max, blocks: [b.id] })),
  ...extra,
});

const HISTORY = partCatalog(
  "hf-geschichte",
  { role: "major", subject: "geschichte", frame: "krpo2021", name: "Geschichte" },
  [module("G1", 54), module("G2", 33), module("GBA", 12)],
  track(
    [
      compulsory("core", "Fachwissenschaft", ["G1", "G2"], 87),
      compulsory("thesis", "Bachelorarbeit", ["GBA"], 12),
      { id: "keySkills", name: "ÜK", ects: { min: 21, max: 21 }, pool: { kind: "own" } },
    ],
    { kind: "moduleDeadline", modules: ["G1"], requiredEcts: 54, deadlineStudySemester: 2 },
    { thesis: "GBA" },
  ),
);

const POLITICS = partCatalog(
  "nf-politik",
  { role: "minor", subject: "politik", frame: "krpo2021", name: "Politik" },
  [module("P1", 30), module("P2", 30)],
  track([compulsory("core", "Fachwissenschaft", ["P1", "P2"], 60)], {
    modules: ["P1"],
    requiredEcts: 30,
    deadlineStudySemester: 4,
  }),
);

const passed = (code: string, grade: number): ModuleState => ({ code, status: "passed", grade });
const TODAY = "2026-12-14";

describe("agent snapshot of a composed degree", () => {
  const degree = composedCatalog(KRPO_2021, [HISTORY, POLITICS], []);
  const data = studyData({
    catalog: degree,
    profile: profile({ track: "standard", studyStart: "WS 2026/27" }),
    modules: [passed("G1", 1.7), passed("G2", 2.3), passed("GBA", 1.3), passed("P1", 2.0)],
  });

  it("exposes per-part Fachnoten with weights on a German-scale composed degree", () => {
    const { grade } = agentProgress(data, TODAY);
    expect(grade.mixedScales).toBeUndefined();
    expect(grade.parts).toEqual([
      { name: "Geschichte", grade: 1.85, weight: expect.closeTo(99 / 159, 6), ects: 99 },
      { name: "Politik", grade: 2, weight: expect.closeTo(60 / 159, 6), ects: 30 },
    ]);
  });

  it("qualifies duplicate block names across parts in ects.blocks and module.countsIn, leaving unique names alone", () => {
    const { ects } = agentProgress(data, TODAY);
    expect(ects.blocks.map((block) => block.name)).toEqual([
      "Geschichte: Fachwissenschaft",
      "Bachelorarbeit",
      "ÜK",
      "Politik: Fachwissenschaft",
    ]);
    const modules = agentModules(data);
    expect(modules.find((m) => m.code === "G1")?.countsIn).toBe("Geschichte: Fachwissenschaft");
    expect(modules.find((m) => m.code === "GBA")?.countsIn).toBe("Bachelorarbeit");
    expect(modules.find((m) => m.code === "P1")?.countsIn).toBe("Politik: Fachwissenschaft");
  });

  it("keeps per-part orientation rules and names each part's orientation milestone", () => {
    const progress = agentProgress(data, TODAY);
    expect(progress.orientation?.parts).toEqual([
      { name: "Geschichte", met: true, ects: 54, required: 54, deadline: "2027-09-30", kind: "moduleDeadline" },
      { name: "Politik", met: true, ects: 30, required: 30, deadline: "2028-09-30", kind: "orientationExam" },
    ]);
    const early = progress.milestones.filter((m) => m.kind === "moduleDeadlines" || m.kind === "orientation");
    expect(early).toEqual([
      expect.objectContaining({ kind: "moduleDeadlines", part: "Geschichte", date: "2027-09-30", done: true }),
      expect.objectContaining({ kind: "orientation", part: "Politik", date: "2028-09-30", done: true }),
    ]);
  });

  it("round-trips composed progress through parseAgentSnapshot and rejects malformed new fields", () => {
    const snapshot = agentSnapshot(
      {
        study: data,
        timetable: { series: [], sessions: [] },
        changes: [],
        todos: [],
        status: { lastRefreshAt: null, problem: null, uniLogin: "none" },
        plan: null,
        cards: null,
        documents: null,
      },
      clockAt(TODAY, "12:00"),
    );
    const json = JSON.parse(JSON.stringify(snapshot)) as AgentSnapshot;
    expect(parseAgentSnapshot(json)).toEqual({ kind: "ok", snapshot: json });
    expect(
      parseAgentSnapshot({
        ...json,
        progress: {
          ...json.progress,
          grade: { ...json.progress.grade, parts: [{ name: "Geschichte", weight: "60%", ects: 99 }] },
        },
      }),
    ).toMatchObject({ kind: "invalid", path: "progress.grade.parts.0.weight" });
    expect(
      parseAgentSnapshot({
        ...json,
        progress: {
          ...json.progress,
          orientation: {
            ...json.progress.orientation!,
            parts: [{ ...json.progress.orientation!.parts![0]!, kind: "other" }],
          },
        },
      }),
    ).toMatchObject({ kind: "invalid", path: "progress.orientation.parts.0.kind" });
    expect(
      parseAgentSnapshot({
        ...json,
        progress: { ...json.progress, milestones: [{ ...json.progress.milestones[0]!, part: 42 }] },
      }),
    ).toMatchObject({ kind: "invalid", path: "progress.milestones.0.part" });
  });

  it("says where the ordinance leaves open how the Gesamtnote is formed, and the server's parser keeps it", () => {
    const hf = "hf-katholische-theologie-po2015";
    const profileOf = { ...profile({ track: "standard", studyStart: "WS 2026/27" }), programme: hf, parts: [hf] };
    const open = studyData({ catalog: catalogOf(profileOf), profile: profileOf, modules: [passed("BAOS 1", 2)] });
    expect(agentProgress(open, TODAY).grade).toMatchObject({
      current: 2,
      unconfirmed: true,
      parts: [{ unconfirmed: true }, { name: "Bachelorarbeit" }],
    });
    expect(agentProgress(data, TODAY).grade.unconfirmed).toBeUndefined();
  });
});
