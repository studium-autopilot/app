import { describe, expect, it } from "vitest";
import { contrast, mix } from "../src/ui/colour";
import { DEFAULT_COLOUR_SET, MODULE_COLOURS, PALETTES, leadColour, lookOf, tint, type ColourSet } from "../src/ui/theme";
import { moduleSwatch, widgetColours } from "./colours";

describe("widgetColours", () => {
  it("draws dark widgets in the app's dark palette", () => {
    // The widgets take the app's tokens, so a palette change reaches them with the next snapshot, without a native build.
    const dark = widgetColours("app").dark;
    expect(dark.card).toBe(PALETTES.dark.card);
    expect(dark.text).toBe(PALETTES.dark.text);
    expect(dark.swatches.m1.fill).toBe(tint("dark", MODULE_COLOURS.dark[0]!, "lecture", PALETTES.dark.card));
  });

  it("draws light widgets in the light palette", () => {
    expect(widgetColours("app").light.card).toBe(PALETTES.light.card);
  });

  it("writes a session's title as the week grid does, readable on the session's fill", () => {
    const colours = widgetColours("app");
    for (const scheme of ["light", "dark"] as const) {
      MODULE_COLOURS[scheme].forEach((colour, index) => {
        for (const outlined of [false, true]) {
          const swatch = colours[scheme].swatches[moduleSwatch(index + 1, outlined)];
          expect(swatch.text).toBe(leadColour(scheme, colour));
          expect(contrast(swatch.text, swatch.fill), `${scheme} ${colour}`).toBeGreaterThanOrEqual(4.5);
        }
      });
    }
  });

  it("draws the default set, the Obsidian template's, unless told otherwise", () => {
    expect(DEFAULT_COLOUR_SET).toBe("obsidian");
    expect(widgetColours()).toEqual(widgetColours("obsidian"));
  });

  it("draws the Obsidian set's widgets in the template's colours, light and dark", () => {
    const colours = widgetColours("obsidian");
    for (const scheme of ["light", "dark"] as const) {
      const p = PALETTES[lookOf(scheme, "obsidian")];
      expect(colours[scheme]).toMatchObject({ card: p.card, text: p.text, faint: p.faint, border: p.border, accentText: p.accentText, today: mix(p.accent, p.card, 0.06) });
      const share = scheme === "light" ? 0.35 : 0.28;
      expect(colours[scheme].swatches.m1).toEqual({ fill: mix(MODULE_COLOURS[lookOf(scheme, "obsidian")][0]!, p.card, share), edge: MODULE_COLOURS[lookOf(scheme, "obsidian")][0], text: p.text });
    }
    expect(colours.displayFont).toBe(widgetColours().displayFont);
  });

  it.each(["app", "obsidian"] as const)("writes every swatch's label readable on its fill, in both sets (%s)", (colourSet: ColourSet) => {
    const colours = widgetColours(colourSet);
    for (const scheme of ["light", "dark"] as const) {
      for (const [key, swatch] of Object.entries(colours[scheme].swatches)) expect(contrast(swatch.text, swatch.fill), `${scheme} ${key}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  // The layouts write a session's room and time in `muted` on its swatch; the template's muted text misses 4.5:1 on a lecture's fill.
  it("writes a session's detail in the Obsidian set readable on every session's fill", () => {
    const colours = widgetColours("obsidian");
    for (const scheme of ["light", "dark"] as const) {
      for (const [key, swatch] of Object.entries(colours[scheme].swatches)) expect(contrast(colours[scheme].muted, swatch.fill), `${scheme} ${key}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(colours[scheme].muted, colours[scheme].card)).toBeGreaterThanOrEqual(4.5);
    }
  });
});
