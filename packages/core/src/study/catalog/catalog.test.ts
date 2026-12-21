import { describe, expect, it } from "vitest";
import { trackRules } from "../rules/track";
import type { TrackId } from "../rules/types";
import { catalog } from "../testFixtures";
import { parseCatalog } from "./load";
import { chosenTrack, forTrack } from "./lookup";
import { bundledCatalog, PROGRAMMES } from "./registry";

const TRACKS: readonly TrackId[] = ["economics", "ba", "none"];

describe("bundled catalogs and parseCatalog", () => {
  it("validates every bundled programme catalog and its ECTS/model-plan totals", () => {
    for (const { id } of PROGRAMMES) {
      const c = bundledCatalog(id);
      expect(parseCatalog(c).kind, id).toBe("ok");
      expect(new Set(c.modules.map((m) => m.code)).size, id).toBe(c.modules.length);
    }
    for (const track of TRACKS) {
      const rules = forTrack(catalog.rules, track);
      expect(rules.blocks.reduce((sum, b) => sum + b.ects.max, 0)).toBe(180);
      expect(rules.modelPlan.reduce((sum, e) => sum + e.ects, 0)).toBe(180);
      expect(rules.orientation).toMatchObject({ requiredEcts: 24, deadlineStudySemester: 4 });
    }
  });

  it("falls back to undecidedTrack while track is open or from another programme", () => {
    expect(chosenTrack(catalog, "ba")).toBe("ba");
    expect(chosenTrack(catalog, "open")).toBeNull();
    expect(chosenTrack(catalog, "doubleDegree")).toBeNull();
    expect(trackRules(catalog, "doubleDegree")).toBe(forTrack(catalog.rules, "none"));
  });

  it("rejects unknown areas, duplicate module codes, mismatched track rules, and bad schema", () => {
    const unknownArea = {
      ...catalog,
      modules: catalog.modules.map((m) => (m.code === "E313" ? { ...m, areas: ["nowhere"] } : m)),
    };
    expect(parseCatalog(unknownArea)).toEqual({ kind: "invalid", issues: ["E313: unknown area nowhere"] });
    expect(parseCatalog({ ...catalog, modules: [...catalog.modules, catalog.modules[0]] })).toEqual({
      kind: "invalid",
      issues: ["duplicate module code"],
    });
    const { none: _none, ...withoutNone } = catalog.rules;
    expect(parseCatalog({ ...catalog, rules: withoutNone })).toEqual({
      kind: "invalid",
      issues: ["rules don't match the tracks"],
    });
    expect(parseCatalog(null).kind).toBe("invalid");
  });
});
