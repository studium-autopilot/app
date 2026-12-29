import { describe, expect, it } from "vitest";
import { contrast } from "./colour";
import { pageColours } from "./pageColours";
import { LOOKS, PALETTES } from "./palette";

const pages = LOOKS.flatMap((look) => [1, 2, 3, 4, 5, 6].map((hue) => ({ look, hue })));

describe("a page's colours", () => {
  it.each(pages)("$look, hue $hue: every word 4.5:1, every mark 3:1", ({ look, hue }) => {
    const { card, bg } = PALETTES[look];
    const page = pageColours(look, hue);
    expect(contrast(page.text, card)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(page.onField, page.field)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(page.onFieldMuted, page.field)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(page.onSoft, page.soft)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(page.mark, card)).toBeGreaterThanOrEqual(3);
    // The done part of the field's bar beside the open one, and the field itself on the page.
    expect(contrast(page.onField, page.fieldTrack)).toBeGreaterThanOrEqual(3);
    expect(contrast(page.field, bg)).toBeGreaterThanOrEqual(2);
  });
});
