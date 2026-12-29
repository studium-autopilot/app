/// <reference types="vite/client" />
/**
 * Every bundled programme catalog loads as the app loads it and is consistent: tracks, references, blocks and sums that can add
 * up to the programme's total, a model plan with the programme's ECTS, and module facts a student can rely on.
 */
import { describe, expect, it } from "vitest";
import { isModuleCode, moduleCodeInText } from "../../moduleCode";
import { CODE_SHAPES } from "../../moduleCodeShapes";
import { CENTRAL_DEPARTMENT } from "../catalog/department";
import { parseCatalog } from "../catalog/load";
import type { ProgrammeCatalog } from "./types";

const files = import.meta.glob<{ default: unknown }>("../../../data/catalogs/*.json", { eager: true });
const catalogs = Object.entries(files).map(
  ([path, file]) => [path.split("/").pop() ?? path, file.default as ProgrammeCatalog] as const,
);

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

  it("keep the grade scale they shipped with: another one would re-read every grade students stored", () => {
    const points = catalogs.filter(([, catalog]) => catalog.grades.kind === "points").map(([, catalog]) => catalog.id);
    expect(points).toEqual(["nf-rechtswissenschaft-po2020", "stex-rechtswissenschaft-po2019"]);
  });

  it("use module codes the app recognises in ILIAS and Alma titles, or say which they don't", () => {
    const unknown = catalogs.flatMap(([, catalog]) =>
      catalog.modules.filter((m) => !isModuleCode(m.code)).map((m) => `${catalog.id} ${m.code}`),
    );
    expect(unknown).toEqual([]);
  });

  it("give a code one module in every catalog: stored states, folders, short names and synced rows are keyed by it", () => {
    const facts = new Map<string, { key: string; catalog: string }>();
    const differing: string[] = [];
    for (const [, catalog] of catalogs) {
      for (const m of catalog.modules) {
        const key = JSON.stringify([m.title, m.titleEn, m.ects, m.graded]);
        const seen = facts.get(m.code);
        if (!seen) facts.set(m.code, { key, catalog: catalog.id });
        else if (seen.key !== key) differing.push(`${m.code}: ${seen.catalog} ${seen.key} ≠ ${catalog.id} ${key}`);
      }
    }
    expect(differing).toEqual([]);
  });

  it("never look for a printed code some catalog prefixes in any title: it names a different module per catalog", () => {
    const distinctive = catalogs.flatMap(([, c]) => {
      const prefix = c.codePrefix;
      if (prefix === undefined) return [];
      const printed = c.modules.filter((m) => m.code.startsWith(prefix)).map((m) => m.code.slice(prefix.length));
      return printed.filter((code) => moduleCodeInText(code) !== null).map((code) => `${c.id} ${code}`);
    });
    expect(distinctive).toEqual([]);
  });

  it("give a code that writes another catalog's code behind a prefix that prefix as codePrefix, so its printed code finds it", () => {
    const codes = new Set(catalogs.flatMap(([, c]) => c.modules.map((m) => m.code)));
    const unprefixed = catalogs.flatMap(([, c]) =>
      c.modules.flatMap((m) =>
        [...m.code.matchAll(/-/g)]
          .map((dash) => (dash.index ?? 0) + 1)
          .filter((end) => codes.has(m.code.slice(end)) && c.codePrefix !== m.code.slice(0, end))
          .map((end) => `${c.id} ${m.code}: codePrefix ${m.code.slice(0, end)}`),
      ),
    );
    expect(unprefixed).toEqual([]);
  });

  it("keep Wirtschaftswissenschaft's code forms to its modules: the central data are keyed by them", () => {
    const wiwiForm = new RegExp(
      `^(?:${CODE_SHAPES.filter((s) => s.department === CENTRAL_DEPARTMENT)
        .map((s) => s.pattern)
        .join("|")})$`,
    );
    const wiwiCodes = new Set(
      catalogs.filter(([, c]) => c.department === CENTRAL_DEPARTMENT).flatMap(([, c]) => c.modules.map((m) => m.code)),
    );
    const foreign = catalogs
      .filter(([, c]) => c.department !== CENTRAL_DEPARTMENT)
      .flatMap(([, c]) =>
        c.modules.filter((m) => wiwiForm.test(m.code) && !wiwiCodes.has(m.code)).map((m) => `${c.id} ${m.code}`),
      );
    expect(foreign).toEqual([]);
  });
});
