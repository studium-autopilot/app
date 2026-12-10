import { describe, expect, it } from "vitest";
import { contrast } from "../../ui/colour";
import { CATEGORY_COLOURS, MODULE_COLOURS, PALETTES, type Scheme } from "../../ui/theme";
import { documentColours } from "./documentColours";

describe("documentColours", () => {
  for (const scheme of ["light", "dark"] as Scheme[]) {
    const palette = PALETTES[scheme];
    for (const module of [...MODULE_COLOURS[scheme], palette.faint]) {
      const colours = documentColours(scheme, { info: CATEGORY_COLOURS[scheme].documents, module, neutral: palette.muted });

      it(`sets every cell and part 3:1 against the card (${scheme}, module ${module})`, () => {
        for (const colour of [colours.news, colours.files, colours.rest, colours.edge]) expect(contrast(colour, palette.card)).toBeGreaterThanOrEqual(3);
      });

      it(`parts what is new 3:1 from the rest, whatever the module's colour (${scheme}, module ${module})`, () => {
        expect(contrast(colours.news, colours.files)).toBeGreaterThanOrEqual(3);
        expect(contrast(colours.news, colours.rest)).toBeGreaterThanOrEqual(3);
      });
    }
  }
});

describe.each(["obsidianLight", "obsidianDark"] as const)("documentColours in the Obsidian set (%s)", (look) => {
  const palette = PALETTES[look];

  it("draws every part in the template's colour itself, each 3:1 against the card", () => {
    for (const module of MODULE_COLOURS[look]) {
      const colours = documentColours(look, { info: CATEGORY_COLOURS[look].documents, module, neutral: palette.muted });
      expect(colours).toEqual({ news: palette.info, files: module, rest: palette.muted, edge: palette.muted });
      for (const colour of Object.values(colours)) expect(contrast(colour, palette.card), colour).toBeGreaterThanOrEqual(3);
    }
  });
});
