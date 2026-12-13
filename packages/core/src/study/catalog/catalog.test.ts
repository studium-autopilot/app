import { describe, expect, it } from "vitest";
import { trackRules } from "../rules/track";
import type { ModuleFacts, ProgrammeCatalog, TrackId } from "../rules/types";
import { catalog } from "../testFixtures";
import { parseCatalog } from "./load";
import { catalogModuleInText, chosenTrack, forTrack } from "./lookup";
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
    const unknownArea = { ...catalog, modules: catalog.modules.map((m) => (m.code === "E313" ? { ...m, areas: ["nowhere"] } : m)) };
    expect(parseCatalog(unknownArea)).toEqual({ kind: "invalid", issues: ["E313: unknown area nowhere"] });
    expect(parseCatalog({ ...catalog, modules: [...catalog.modules, catalog.modules[0]] })).toEqual({ kind: "invalid", issues: ["duplicate module code"] });
    const { none: _none, ...withoutNone } = catalog.rules;
    expect(parseCatalog({ ...catalog, rules: withoutNone })).toEqual({ kind: "invalid", issues: ["rules don't match the tracks"] });
    expect(parseCatalog(null).kind).toBe("invalid");
  });
});

describe("catalogModuleInText", () => {
  const facts = (code: string): ModuleFacts => ({
    code, title: "Modul", titleEn: "Module", ects: 6, graded: true, areas: [], recommendedSemester: 1, offered: ["winter"], languages: ["de"],
    assessment: "Klausur", countsTowardDegree: true,
  });
  // An invented programme of another department whose handbook prints generic codes, two of them under the catalog's prefix.
  const other: ProgrammeCatalog = { ...catalog, id: "ma-test-po2026", department: "test", codePrefix: "MEW-", modules: ["MEW-MA-01", "MEW-MA-10", "OC1"].map(facts) };

  it("lets the first distinctive code decide, as for every Wirtschaftswissenschaft course", () => {
    expect(catalogModuleInText(catalog, "Klausur B110 (WS 2026/27)")?.code).toBe("B110");
    expect(catalogModuleInText(catalog, "Tutorium Gruppe 2")).toBeNull();
    // Another programme's code names the course: it lands on none of this catalog's modules.
    expect(catalogModuleInText(other, "B110 mit Übung OC1")).toBeNull();
  });

  it("finds the catalog's own generic codes, and a prefixed code as its handbook prints it, as whole words", () => {
    expect(catalogModuleInText(other, "Übung OC1 (Gruppe 2)")?.code).toBe("OC1");
    expect(catalogModuleInText(other, "MA-01 Medientheorie")?.code).toBe("MEW-MA-01");
    expect(catalogModuleInText(other, "Kolloquium MEW-MA-10")?.code).toBe("MEW-MA-10");
    expect(catalogModuleInText(other, "MA-010 und TOC1")).toBeNull();
  });

  it("takes an own code only as a word of its own: an umlaut or a lowercase letter beside it makes it part of another word", () => {
    expect(catalogModuleInText(other, "ÜOC1 Übersicht")).toBeNull();
    expect(catalogModuleInText(other, "OC1a Vertiefung")).toBeNull();
    expect(catalogModuleInText(other, "Seminar MA-01ä")).toBeNull();
    expect(catalogModuleInText(other, "OC1-Übung, Gruppe 2")?.code).toBe("OC1");
    expect(catalogModuleInText(other, "Folien (MA-01)")?.code).toBe("MEW-MA-01");
  });

  it("finds every bundled catalog's prefixed module by its printed code, but a single letter's and BA's and MA's", () => {
    const generic = /^(?:\p{L}|BA|MA)$/u;
    const checked: string[] = [];
    for (const { id } of PROGRAMMES) {
      const c = bundledCatalog(id);
      const prefix = c.codePrefix;
      if (!prefix) continue;
      for (const { code } of c.modules) {
        const printed = code.startsWith(prefix) ? code.slice(prefix.length) : "";
        if (!printed || c.modules.some((m) => m.code === printed)) continue;
        const found = catalogModuleInText(c, `Übung ${printed} (WS 2026/27)`)?.code ?? null;
        expect(found, `${id} ${printed}`).toBe(generic.test(printed) ? null : code);
        checked.push(printed);
      }
    }
    expect(checked).toEqual(expect.arrayContaining(["AC1", "TC", "SK", "AL", "OP", "PGK3", "FINAL", "M 1", "MA-MuSa-01", "M13", "P", "BA", "MA"]));
  });
});
