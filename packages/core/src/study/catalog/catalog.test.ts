import { describe, expect, it } from "vitest";
import { trackRules } from "../rules/track";
import type { Block, ProgrammeCatalog, TrackId } from "../rules/types";
import { catalog } from "../testFixtures";
import { parseCatalog } from "./load";
import { catalogModule, chosenTrack, forTrack } from "./lookup";
import { bundledCatalog, PROGRAMMES } from "./registry";

const TRACKS: readonly TrackId[] = ["economics", "ba", "none"];
const blocks = (track: TrackId) => forTrack(catalog.rules, track).blocks;
const block = (track: TrackId, id: string): Block => {
  const found = blocks(track).find((b) => b.id === id);
  if (!found) throw new Error(`${track} ${id}`);
  return found;
};
const codes = (b: Block) => (b.pool.kind === "modules" || b.pool.kind === "choose" ? [...b.pool.codes].sort() : []);

describe("bundled catalog (B.Sc. EcoBA)", () => {
  it("holds the 87 modules of the template with unique codes", () => {
    expect(catalog.modules).toHaveLength(87);
    expect(new Set(catalog.modules.map((m) => m.code)).size).toBe(87);
    expect(catalog.tracks.map((t) => t.name)).toEqual(["Economics", "Business Administration", "ohne Spezialisierung"]);
    expect(catalog.tracks.map((t) => t.id)).toEqual(TRACKS);
    expect(catalog.undecidedTrack).toBe("none");
  });

  it("adds up to 180 ECTS per track, in the blocks and in each model plan, 30 per semester", () => {
    for (const track of TRACKS) {
      const rules = forTrack(catalog.rules, track);
      expect(rules.blocks.reduce((total, b) => total + b.ects.max, 0)).toBe(180);
      expect(rules.modelPlan.reduce((total, e) => total + e.ects, 0)).toBe(180);
      for (let fs = 1; fs <= 6; fs++) {
        expect(rules.modelPlan.filter((e) => e.studySemester === fs).reduce((total, e) => total + e.ects, 0)).toBe(30);
      }
    }
  });

  it("has the compulsory part of each track as a list (84 / 84 / 60 ECTS)", () => {
    for (const [track, ects] of [["economics", 84], ["ba", 84], ["none", 60]] as const) {
      const compulsory = codes(block(track, "compulsory")).reduce((total, code) => total + (catalogModule(catalog, code)?.ects ?? 0), 0);
      expect(compulsory).toBe(ects);
    }
  });

  it("has the six orientation modules, 24 of their 36 ECTS required by the end of the 4th semester (§ 8 BT)", () => {
    for (const track of TRACKS) {
      expect(forTrack(catalog.rules, track).orientation).toEqual({
        modules: ["B110", "S100", "S110", "E101", "S111", "B200"],
        requiredEcts: 24,
        deadlineStudySemester: 4,
      });
    }
  });

  it("has Profilbildung as choose lists: BA picks from B290, E210, S220; ohne Spezialisierung by discipline", () => {
    expect(codes(block("ba", "profile"))).toEqual(["B290", "E210", "S220"]);
    expect(codes(block("none", "profileEconomics"))).toEqual(["B240", "E210", "E230", "S220"]);
    expect(codes(block("none", "profileBusiness"))).toEqual(["B220", "B240", "B250", "B290", "J200", "S220"]);
    expect(blocks("economics").some((b) => b.pool.kind === "choose")).toBe(false);
  });

  it("has three Schwerpunkte of 15–30 ECTS with the discipline rule of each track", () => {
    const pools = TRACKS.map((track) => [block(track, "focus").ects.max, block(track, "focus").pool]);
    expect(pools).toEqual([
      [75, { kind: "areas", count: { min: 3, max: 3 }, perArea: { min: 15, max: 30 }, minByTag: { economics: 2, business: 0 } }],
      [63, { kind: "areas", count: { min: 3, max: 3 }, perArea: { min: 15, max: 30 }, minByTag: { economics: 0, business: 2 } }],
      [63, { kind: "areas", count: { min: 3, max: 3 }, perArea: { min: 15, max: 30 }, minByTag: { economics: 1, business: 1 } }],
    ]);
  });

  it("tags the areas: Data Science counts for both disciplines, Elective Studies for neither and takes any module", () => {
    const area = (id: string) => catalog.areas.find((a) => a.id === id);
    expect(area("dataScience")).toMatchObject({ name: "Data Science", tags: ["economics", "business"] });
    expect(area("electiveStudies")).toEqual({ id: "electiveStudies", name: "Elective Studies", tags: [], anyModule: true });
  });

  it("takes S312's areas from its module description and keeps the conflict as a gap", () => {
    expect(catalogModule(catalog, "S312")?.areas).toEqual(["dataScience", "electiveStudies"]);
    expect(catalog.gaps.map((g) => g.id)).toEqual(["s312", "profileOnce", "gradeTruncation"]);
  });

  it("lists the ungraded modules and keeps the maths course outside the degree", () => {
    expect(catalog.modules.filter((m) => !m.graded).map((m) => m.code).sort()).toEqual(["DS321", "E381", "SQ100", "SQ888"]);
    expect(catalog.modules.filter((m) => !m.countsTowardDegree).map((m) => m.code)).toEqual(["SQ888"]);
  });

  it("orders each module's areas with the template default first, and every module outside the lists has one", () => {
    expect(catalogModule(catalog, "DS320")?.areas[0]).toBe("dataScience");
    const listed = new Set(TRACKS.flatMap((track) => blocks(track).flatMap(codes)));
    const outside = catalog.modules.filter((m) => m.countsTowardDegree && m.code !== "SQ100" && !listed.has(m.code));
    expect(outside.every((m) => m.areas.length > 0)).toBe(true);
  });

  it("names the milestones: the track before the 3rd semester, a semester abroad in the 5th, the thesis BA302", () => {
    expect(catalog.trackChoiceStudySemester).toBe(3);
    for (const track of TRACKS) {
      expect(forTrack(catalog.rules, track)).toMatchObject({ milestones: [{ kind: "studyAbroad", studySemester: 5 }], thesis: "BA302" });
    }
  });
});

describe("tracks", () => {
  it("names every module of the model plans in a few words, by its short name or its title (Philip, 12.11.)", () => {
    expect(["B240", "B250", "BA302", "SQ100"].map((code) => catalogModule(catalog, code)?.short)).toEqual([
      "Personal & Org.",
      "ReWe & Steuern",
      "Bachelorarbeit",
      "Schlüsselqual.",
    ]);
    for (const track of TRACKS) {
      for (const entry of forTrack(catalog.rules, track).modelPlan) {
        if (entry.kind !== "module") continue;
        const module = catalogModule(catalog, entry.code);
        expect((module?.short ?? module?.title ?? "").length, `${track} ${entry.code}`).toBeLessThanOrEqual(18);
      }
    }
  });

  it("gives a module the same short name in every programme that has it", () => {
    const shorts = new Map<string, string>();
    for (const { id } of PROGRAMMES) {
      for (const module of bundledCatalog(id).modules) {
        if (!module.short) continue;
        expect(shorts.get(module.code) ?? module.short, `${id} ${module.code}`).toBe(module.short);
        shorts.set(module.code, module.short);
      }
    }
  });

  it("counts the choice as open until the student picks one of this catalog's tracks", () => {
    expect(chosenTrack(catalog, "ba")).toBe("ba");
    expect(chosenTrack(catalog, "open")).toBeNull();
    // A profile kept from another programme names a track this catalog doesn't have.
    expect(chosenTrack(catalog, "doubleDegree")).toBeNull();
    expect(trackRules(catalog, "doubleDegree")).toBe(forTrack(catalog.rules, "none"));
  });

  it("has the only track of a single-track programme chosen from the start", () => {
    const single: ProgrammeCatalog = { ...catalog, tracks: [{ id: "standard", name: "Standard" }], undecidedTrack: "standard" };
    expect(chosenTrack(single, "open")).toBe("standard");
  });

  it("uses the rules of ohne Spezialisierung while the track is open", () => {
    expect(trackRules(catalog, "open")).toBe(forTrack(catalog.rules, "none"));
    expect(block("economics", "focus").ects.min).toBe(75);
  });
});

describe("parseCatalog", () => {
  it("accepts the bundled data and rejects broken references instead of guessing", () => {
    expect(parseCatalog(catalog).kind).toBe("ok");
    const unknownArea = { ...catalog, modules: catalog.modules.map((m) => (m.code === "E313" ? { ...m, areas: ["nowhere"] } : m)) };
    expect(parseCatalog(unknownArea)).toEqual({ kind: "invalid", issues: ["E313: unknown area nowhere"] });
    const duplicate = { ...catalog, modules: [...catalog.modules, catalog.modules[0]] };
    expect(parseCatalog(duplicate)).toEqual({ kind: "invalid", issues: ["duplicate module code"] });
  });

  it("checks the rules against the catalog's own track ids", () => {
    const { none: _none, ...withoutNone } = catalog.rules;
    expect(parseCatalog({ ...catalog, rules: withoutNone })).toEqual({ kind: "invalid", issues: ["rules don't match the tracks"] });
    expect(parseCatalog({ ...catalog, undecidedTrack: "open" })).toEqual({ kind: "invalid", issues: ["undecidedTrack open is not a track"] });
    const renamed = { ...catalog, tracks: catalog.tracks.map((t) => (t.id === "none" ? { ...t, id: "open" } : t)) };
    const result = parseCatalog(renamed);
    expect(result.kind === "invalid" && result.issues.slice(0, 2)).toEqual(["`open` is not a track id", "undecidedTrack none is not a track"]);
  });

  it("reports schema problems with their path", () => {
    const badCode = { ...catalog, modules: [{ ...catalog.modules[0], code: "b110" }] };
    const result = parseCatalog(badCode);
    expect(result.kind).toBe("invalid");
    expect(result.kind === "invalid" && result.issues[0]).toContain("modules.0.code");
    const badPool = { ...catalog, rules: { ...catalog.rules, none: { ...catalog.rules.none, blocks: [{ id: "x", name: "X", ects: { min: 0, max: 0 }, pool: { kind: "all" } }] } } };
    expect(parseCatalog(badPool).kind).toBe("invalid");
    expect(parseCatalog(null).kind).toBe("invalid");
  });
});
