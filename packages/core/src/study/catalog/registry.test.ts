/// <reference types="vite/client" />
import { describe, expect, it } from "vitest";
import { OTHER_PROGRAMME } from "./other";
import { bundledCatalog, DEFAULT_PROGRAMME, isOtherProgramme, PROGRAMMES, programmeOf } from "./registry";

const files = Object.keys(import.meta.glob("../../../data/catalogs/*.json")).map((path) => path.split("/").pop()?.replace(/\.json$/, ""));

describe("programme registry", () => {
  it("offers every bundled catalog once, under the catalog's own name", () => {
    expect(PROGRAMMES.map((p) => p.id).sort()).toEqual([...files].sort());
    for (const programme of PROGRAMMES) expect(bundledCatalog(programme.id).programme).toBe(programme.name);
  });

  it("lists the programmes grouped by degree", () => {
    const degrees = PROGRAMMES.map((p) => p.degree);
    expect([...new Set(degrees)]).toEqual(["bachelor", "master", "teaching", "minor"]);
    expect(PROGRAMMES.find((p) => p.id === "nf-vwl-po2023")?.degree).toBe("minor");
  });

  it("reads a profile without a programme, or with one this version doesn't have, as EcoBA", () => {
    expect(programmeOf({})).toBe(DEFAULT_PROGRAMME);
    expect(programmeOf({ programme: "msc-economics-po2023" })).toBe("msc-economics-po2023");
    expect(programmeOf({ programme: "msc-economics-po2031" })).toBe(DEFAULT_PROGRAMME);
    expect(bundledCatalog().id).toBe("ecoba-po2023");
  });

  it("parses each catalog once and refuses an unknown id", () => {
    expect(bundledCatalog("bsc-ie-po2023")).toBe(bundledCatalog("bsc-ie-po2023"));
    expect(() => bundledCatalog("msc-economics-po2031")).toThrow(/No bundled catalog/);
  });

  it("keeps a programme the app has no catalog for as its own, with an empty catalog, never offered in the picker", () => {
    expect(programmeOf({ programme: OTHER_PROGRAMME })).toBe(OTHER_PROGRAMME);
    expect(isOtherProgramme({ programme: OTHER_PROGRAMME })).toBe(true);
    expect(isOtherProgramme({})).toBe(false);
    expect(isOtherProgramme({ programme: "bsc-ie-po2023" })).toBe(false);
    const catalog = bundledCatalog(OTHER_PROGRAMME);
    expect(catalog.modules).toEqual([]);
    expect(catalog.areas).toEqual([]);
    expect(catalog.tracks).toHaveLength(1);
    expect(PROGRAMMES.some((p) => p.id === OTHER_PROGRAMME)).toBe(false);
  });
});
