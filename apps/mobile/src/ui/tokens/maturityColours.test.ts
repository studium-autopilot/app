import { describe, expect, it } from "vitest";
import { contrast, luminance } from "./colour";
import { maturityColours } from "./maturityColours";
import { CATEGORY_COLOURS, LOOKS, PALETTES, schemeOf } from "./theme";

describe.each(LOOKS)("the maturity bar in %s", (look) => {
  const { card } = PALETTES[look];
  const marks = maturityColours(look, CATEGORY_COLOURS[look].learning);
  const fills = [marks.new.fill, marks.learning.fill, marks.young.fill, marks.mature.fill];

  it("goes from new to learnt in one direction of brightness, so the parts differ without colour vision", () => {
    const steps = fills.map(luminance);
    const sorted = [...steps].sort((a, b) => (schemeOf(look) === "light" ? b - a : a - b));
    expect(steps).toEqual(sorted);
    for (let i = 1; i < fills.length; i++) expect(contrast(fills[i]!, fills[i - 1]!)).toBeGreaterThanOrEqual(1.5);
  });

  it("has young and learnt 3:1 apart and 3:1 from the card, new and learning framed 3:1", () => {
    expect(contrast(marks.young.fill, card)).toBeGreaterThanOrEqual(3);
    expect(contrast(marks.mature.fill, marks.young.fill)).toBeGreaterThanOrEqual(3);
    expect(contrast(marks.new.edge!, card)).toBeGreaterThanOrEqual(3);
    expect(contrast(marks.learning.edge!, card)).toBeGreaterThanOrEqual(3);
    expect(contrast(marks.learning.edge!, marks.learning.fill)).toBeGreaterThanOrEqual(3);
  });
});
