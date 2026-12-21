import { bundledCatalog, moduleShortName, PROGRAMMES } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import shortNames from "../../../../../packages/core/data/short-names.json";
import { SHRINK } from "../text/textWidth";
import { boxLines, linesFit, MIN_PIECE, nameForms } from "./boxLines";

// Narrowest iPhone 45-minute week box (iPhone SE, 375 pt screen -> ~52.1 pt text width, 59.2 pt at SHRINK).
const NARROW_BOX_WIDE = 52.1 / SHRINK;

function fitsTwoLines(text: string): boolean {
  const lines = boxLines(text, NARROW_BOX_WIDE, "semibold", true, MIN_PIECE);
  return lines.length <= 2 && linesFit(lines, NARROW_BOX_WIDE, "semibold");
}

describe("week-box fit for short-names.json and bundled catalogs", () => {
  it("fits every short-names.json entry into 2 lines of the narrowest iPhone 45-minute box", () => {
    const failed = Object.entries(shortNames)
      .filter(([, name]) => !fitsTwoLines(name))
      .map(([code, name]) => `${code}: "${name}"`);
    expect(failed).toEqual([]);
  });

  it("fits every bundled catalog module's short name (or its main form) into 2 lines", () => {
    const failed: string[] = [];
    for (const { id } of PROGRAMMES) {
      const catalog = bundledCatalog(id);
      for (const module of catalog.modules) {
        const name = moduleShortName(catalog, module.code);
        if (!nameForms(name).some(fitsTwoLines)) failed.push(`${id} ${module.code}: "${name}"`);
      }
    }
    expect(failed).toEqual([]);
  });
});
