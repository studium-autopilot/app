import { describe, expect, it } from "vitest";
import { chipColours } from "./chipColours";
import { contrast, over } from "./colour";
import { themeFor } from "./theme";

/**
 * The Obsidian set as every device's default (review 17.11.): what shows a control's state stands 3:1 from what lies beside it
 * (WCAG 1.4.11), a label 4.5:1 on its fill (1.4.3). The template's chosen tone stood 1.4:1 / 1.6:1 from its track, an exam's
 * chip 1.3:1 on the card, dark's switch 2.2:1.
 */
describe.each(["obsidianLight", "obsidianDark"] as const)("the Obsidian set's states (%s)", (look) => {
  const theme = themeFor(look);
  const p = theme.colors;
  // What tells the chosen one apart: its ring where the set draws one, else its fill.
  const chosen = theme.selectionRing ?? p.selection;

  it("parts a chosen segment from the track the others lie on, 3:1", () => {
    expect(contrast(chosen, p.surface2)).toBeGreaterThanOrEqual(3);
    expect(contrast(chosen, p.selection)).toBeGreaterThanOrEqual(3);
    expect(contrast(p.onSelection, p.selection)).toBeGreaterThanOrEqual(4.5);
  });

  it("parts a chosen chip from the card and from the framed chip beside it, 3:1", () => {
    expect(contrast(chosen, p.card)).toBeGreaterThanOrEqual(3);
    expect(contrast(chosen, p.borderStrong)).toBeGreaterThanOrEqual(3);
  });

  it("draws an exam's chip solid, 3:1 on the card, the page and today's cell, under a white label 4.5:1", () => {
    const { shape, fill, text } = chipColours(look, "exam");
    expect(shape).toBe("solid");
    expect(text).toBe(p.onAccent);
    expect(contrast(text, fill)).toBeGreaterThanOrEqual(4.5);
    for (const surface of [p.card, p.bg, over(p.todaySoft, p.card)]) expect(contrast(fill, surface), surface).toBeGreaterThanOrEqual(3);
  });

  it("draws a switch that is on 3:1 on every surface it lies on, under its white thumb", () => {
    for (const surface of [p.card, p.bg, p.surface2]) expect(contrast(p.switchOn, surface), surface).toBeGreaterThanOrEqual(3);
    expect(contrast("#ffffff", p.switchOn)).toBeGreaterThanOrEqual(4.5);
  });
});
