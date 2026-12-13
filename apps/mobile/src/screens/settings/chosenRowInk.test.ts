import { describe, expect, it } from "vitest";
import { contrast, over } from "../../ui/colour";
import { PALETTES, type Look } from "../../ui/palette";
import { ink } from "../../ui/theme";
import { chosenRowWarn } from "./chosenRowInk";

describe("chosenRowWarn", () => {
  it.each(Object.keys(PALETTES) as Look[])("draws an amber state on the chosen row at 4.5:1 or more (%s)", (look) => {
    const colors = PALETTES[look];
    // The tint is rgba: passing it to `ink` directly threw ("not a #rrggbb colour") and took the page down.
    const word = chosenRowWarn((colour, background) => ink(look, colour, background), colors);
    expect(contrast(word, over(colors.accentSoft, colors.card))).toBeGreaterThanOrEqual(4.5);
  });
});
