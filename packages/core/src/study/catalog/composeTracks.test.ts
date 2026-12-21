import { describe, expect, it } from "vitest";
import type { CatalogPart, ModuleFacts, ProgrammeCatalog, TrackRules } from "../rules/types";
import { composedTracks } from "./composeTracks";
import { BED_2015 } from "./frames/lehramt";
import type { Frame } from "./frames/types";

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

const GRADES = { steps: [1, 1.3, 1.7, 2, 2.3, 2.7, 3, 3.3, 3.7, 4, 5], passedUpTo: 4, decimals: 1 };
const block = (id: string, codes: string[], ects: number) => ({
  id,
  name: id,
  ects: { min: ects, max: ects },
  pool: { kind: "modules" as const, codes },
});

const rules = (thesis?: string): TrackRules => ({
  totalEcts: thesis ? 87 : 81,
  regularStudySemesters: 6,
  maxStudySemesters: 12,
  additionalMaxEcts: 0,
  blocks: thesis ? [block("core", ["M1"], 81), block("thesis", [thesis], 6)] : [block("core", ["M1"], 81)],
  sums: [],
  grade: { groups: [{ blocks: ["core"], weight: 1 }] },
  ...(thesis ? { thesis } : {}),
  modelPlan: [],
});

function partCatalog(
  id: string,
  part: Omit<CatalogPart, "sources">,
  tracks: Record<string, { name: string; thesis?: string }>,
): ProgrammeCatalog {
  const codes = new Set<string>(["M1"]);
  for (const t of Object.values(tracks)) if (t.thesis) codes.add(t.thesis);
  return {
    id,
    programme: id,
    university: "Universität Tübingen",
    department: "erfunden",
    faculty: "phil",
    part: { ...part, sources: [] },
    sources: [],
    modules: [...codes].map((code) => module(code, code === "M1" ? 81 : 6)),
    areas: [],
    tracks: Object.entries(tracks).map(([trackId, info]) => ({ id: trackId, name: info.name })),
    undecidedTrack: Object.keys(tracks)[0] as string,
    rules: Object.fromEntries(Object.entries(tracks).map(([trackId, info]) => [trackId, rules(info.thesis)])),
    grades: GRADES,
    gaps: [],
    unchecked: [],
  };
}

describe("composedTracks", () => {
  it("keeps specialization track names when a part has multiple non-thesis tracks and another part carries the thesis", () => {
    const englisch = partCatalog(
      "bed-en-test",
      { frame: "bed2015", role: "subject", subject: "englisch", name: "Englisch" },
      {
        withThesis: { name: "Bachelorarbeit in Englisch", thesis: "ENBA" },
        withoutThesis: { name: "Bachelorarbeit in einem anderen Fach" },
      },
    );
    const sport = partCatalog(
      "bed-sp-test",
      { frame: "bed2015", role: "subject", subject: "sport", name: "Sport" },
      {
        spec1WithThesis: { name: "Profil A · Bachelorarbeit in Sport", thesis: "SPBA" },
        spec2WithThesis: { name: "Profil B · Bachelorarbeit in Sport", thesis: "SPBA" },
        spec1WithoutThesis: { name: "Profil A" },
        spec2WithoutThesis: { name: "Profil B" },
      },
    );

    const tracks = composedTracks(BED_2015, [englisch, sport], ["education"]);
    expect(tracks.map((t) => ({ id: t.id, name: t.name }))).toEqual([
      { id: "withThesis+spec1WithoutThesis", name: "Bachelorarbeit in Englisch · Profil A" },
      { id: "withThesis+spec2WithoutThesis", name: "Bachelorarbeit in Englisch · Profil B" },
      { id: "withoutThesis+spec1WithThesis", name: "Profil A · Bachelorarbeit in Sport" },
      { id: "withoutThesis+spec2WithThesis", name: "Profil B · Bachelorarbeit in Sport" },
    ]);
  });

  it("avoids double-thesis combos in fallback when no combination is allowed", () => {
    const a = partCatalog(
      "bed-a-test",
      { frame: "bed2015", role: "subject", subject: "a", name: "Fach A" },
      {
        withThesis: { name: "BA A", thesis: "ABA" },
        withoutThesis: { name: "Ohne BA A" },
      },
    );
    const b = partCatalog(
      "bed-b-test",
      { frame: "bed2015", role: "subject", subject: "b", name: "Fach B" },
      {
        withThesis: { name: "BA B", thesis: "BBA" },
        withoutThesis: { name: "Ohne BA B" },
      },
    );
    // Frame only lets education carry the thesis, with no missing education slot: no combo is `allowed`.
    const disallowedFrame: Frame = { ...BED_2015, thesis: { roles: ["education"], weight: 5 } };
    const fallbackZero = composedTracks(disallowedFrame, [a, b], []);
    expect(fallbackZero).toHaveLength(1);
    expect(fallbackZero[0]?.tracks).toEqual(["withoutThesis", "withoutThesis"]);
    expect(fallbackZero[0]?.thesisPart).toBeNull();

    // If Part 0 always carries a thesis (no 0-carrier combo exists), fallback still prefers 1-carrier over 2-carrier.
    const alwaysThesis = partCatalog(
      "bed-a-only",
      { frame: "bed2015", role: "subject", subject: "a", name: "Fach A" },
      { withThesis: { name: "BA A", thesis: "ABA" } },
    );
    const fallbackOne = composedTracks(disallowedFrame, [alwaysThesis, b], []);
    expect(fallbackOne).toHaveLength(1);
    expect(fallbackOne[0]?.tracks).toEqual(["withThesis", "withoutThesis"]);
    expect(fallbackOne[0]?.thesisPart).toBe(0);
  });
});
