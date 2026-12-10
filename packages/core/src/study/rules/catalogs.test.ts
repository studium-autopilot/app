/// <reference types="vite/client" />
/**
 * Every bundled programme catalog loads as the app loads it and is consistent: tracks, references, blocks and sums that can add
 * up to the programme's total, a model plan with the programme's ECTS, and module facts a student can rely on.
 */
import { describe, expect, it } from "vitest";
import { isModuleCode } from "../../moduleCode";
import { parseCatalog } from "../catalog/load";
import type { ProgrammeCatalog } from "./types";

const files = import.meta.glob<{ default: unknown }>("../../../data/catalogs/*.json", { eager: true });
const catalogs = Object.entries(files).map(([path, file]) => [path.split("/").pop() ?? path, file.default as ProgrammeCatalog] as const);

describe("bundled programme catalogs", () => {
  it("are there, one file per id", () => {
    expect(catalogs.length).toBeGreaterThan(0);
    for (const [file, catalog] of catalogs) expect(file).toBe(`${catalog.id}.json`);
  });

  for (const [file, catalog] of catalogs) {
    it(`${file} is consistent`, () => {
      // The app's loader: the schema, then the cross references.
      const parsed = parseCatalog(catalog);
      expect(parsed.kind === "invalid" ? parsed.issues : []).toEqual([]);
      for (const module of catalog.modules) {
        if (module.countsTowardDegree) expect(module.ects, module.code).toBeGreaterThan(0);
        expect(module.title.trim(), module.code).not.toBe("");
      }
      expect(catalog.sources.length).toBeGreaterThan(0);
    });
  }

  it("use module codes the app recognises in ILIAS and Alma titles, or say which they don't", () => {
    const unknown = catalogs.flatMap(([, catalog]) => catalog.modules.filter((m) => !isModuleCode(m.code)).map((m) => `${catalog.id} ${m.code}`));
    expect(unknown).toEqual([]);
  });
});
