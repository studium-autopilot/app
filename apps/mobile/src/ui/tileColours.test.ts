import { describe, expect, it } from "vitest";
import { contrast, mix } from "./colour";
import { OBSIDIAN_AMBER } from "./obsidianPalette";
import { themeFor, type Category } from "./theme";
import { tileColours } from "./tileColours";

const CATEGORIES: readonly Category[] = ["teaching", "exam", "deadline", "learning", "documents", "neutral"];

describe("tileColours", () => {
  it.each(["light", "dark"] as const)("says the category in the app's own set: edge, label and bar in its colour (%s)", (look) => {
    const theme = themeFor(look);
    const { colors } = theme;
    for (const category of CATEGORIES) {
      const colour = theme.categories[category];
      const neutral = category === "neutral";
      expect(tileColours(theme, category, false), category).toEqual({
        background: colors.card, border: colors.frame, edge: theme.edgeColour(colour), label: neutral ? null : colour, bar: neutral ? undefined : colour,
      });
    }
    // The one tile where something waits: amber all round on amber's soft tint.
    expect(tileColours(theme, "deadline", true)).toMatchObject({ background: theme.tint(colors.warn, "soft", colors.card), border: colors.warn, edge: colors.warn, label: colors.warn });
  });

  it.each(["obsidianLight", "obsidianDark"] as const)("draws the template's tile in the Obsidian set: the text colour on top, a muted label, the accent's bar (%s)", (look) => {
    const theme = themeFor(look);
    const { colors } = theme;
    const amber = OBSIDIAN_AMBER[theme.scheme];
    for (const category of CATEGORIES.filter((category) => category !== "deadline")) {
      expect(tileColours(theme, category, false), category).toEqual({ background: colors.card, border: colors.frame, edge: colors.text, label: null, bar: undefined });
    }
    // Only the deadline's tile speaks in colour: the template's amber on top, the label in amber as a word.
    expect(tileColours(theme, "deadline", false)).toEqual({ background: colors.card, border: colors.frame, edge: amber, label: colors.warn, bar: undefined });
    const waiting = tileColours(theme, "deadline", true);
    expect(waiting).toMatchObject({ background: mix(amber, colors.card, 0.08), border: colors.frame, edge: amber });
    expect(contrast(waiting.label!, waiting.background)).toBeGreaterThanOrEqual(4.5);
    for (const colour of [colors.text, colors.muted]) expect(contrast(colour, waiting.background), colour).toBeGreaterThanOrEqual(4.5);
  });
});
