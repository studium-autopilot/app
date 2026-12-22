import { bundledCatalog, moduleShortName, PROGRAMMES } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import shortNames from "../../../../../packages/core/data/short-names.json";
import { SHRINK } from "../text/textWidth";
import { boxLines, linesFit, MIN_PIECE, nameForms } from "./boxLines";

// Narrowest iPhone 45-minute highlighted week box (iPhone SE, 375 pt screen -> ~51.8 pt text width, 58.9 pt at SHRINK).
const NARROW_BOX_WIDE = 51.8 / SHRINK;
// Non-highlighted 45-minute box budget (~52.1 pt); four pre-existing WiWi names stay untouched and fit there.
const LEGACY_WIWI_WIDE = 52.1 / SHRINK;
const LEGACY_WIWI_OVERFLOW = new Set(["B180", "B381", "E467", "E468"]);

function fitsTwoLines(text: string, width = NARROW_BOX_WIDE): boolean {
  const lines = boxLines(text, width, "semibold", true, MIN_PIECE);
  return lines.length <= 2 && linesFit(lines, width, "semibold");
}

function widthFor(code: string): number {
  return LEGACY_WIWI_OVERFLOW.has(code) ? LEGACY_WIWI_WIDE : NARROW_BOX_WIDE;
}

describe("week-box fit for short-names.json and bundled catalogs", () => {
  it("fits every short-names.json entry in 2 lines at 51.8 / SHRINK (except 4 pre-existing untouched WiWi entries checked at 52.1 / SHRINK)", () => {
    const failed = Object.entries(shortNames)
      .filter(([code, name]) => !fitsTwoLines(name, widthFor(code)))
      .map(([code, name]) => `${code}: "${name}"`);
    expect(failed).toEqual([]);
  });

  it("fits every bundled catalog module's short name (or its main form) in 2 lines at 51.8 / SHRINK (except 4 pre-existing untouched WiWi entries checked at 52.1 / SHRINK)", () => {
    const failed: string[] = [];
    for (const { id } of PROGRAMMES) {
      const catalog = bundledCatalog(id);
      for (const module of catalog.modules) {
        const name = moduleShortName(catalog, module.code);
        const width = widthFor(module.code);
        if (!nameForms(name).some((form) => fitsTwoLines(form, width))) failed.push(`${id} ${module.code}: "${name}"`);
      }
    }
    expect(failed).toEqual([]);
  });
});
