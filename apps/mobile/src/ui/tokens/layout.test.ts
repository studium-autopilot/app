import { describe, expect, it } from "vitest";
import { headTop, layoutFor, paneLayout, rowTop } from "./layout";
import { SPACE } from "./theme";

describe("headTop", () => {
  it("keeps a phone-width head clear of a window's top edge where there is no inset (web export, narrow Windows window)", () => {
    expect(headTop(0, false)).toBe(SPACE.s);
  });

  it("moves a Dynamic Island phone's head up into the band under the island", () => {
    expect(headTop(59, false)).toBe(54);
    expect(headTop(47, false)).toBe(47);
  });

  it("starts an iPad's head a little under its safe area", () => {
    expect(headTop(24, true)).toBe(24 + SPACE.s);
  });
});

describe("rowTop", () => {
  it("brings a row below the status bar's band, not under the clock", () => {
    for (const [inset, regular] of [
      [59, false],
      [47, false],
      [24, true],
      [32, true],
    ] as const)
      expect(rowTop(inset, regular)).toBeGreaterThan(headTop(inset, regular));
  });

  it("leaves a page without a status bar, and one under a pinned head, as they were", () => {
    expect(rowTop(0, false)).toBe(SPACE.l);
    expect(rowTop(0, true)).toBe(SPACE.l);
    expect(rowTop(59, false, true)).toBe(SPACE.l);
  });
});

describe("paneLayout", () => {
  it("measures the columns on the pane, and an iPad's look on the window", () => {
    const window = layoutFor(1376, 1);
    expect(window).toMatchObject({ width: 1376, wide: true });
    expect(paneLayout(window, 992)).toMatchObject({ width: 992, wide: false, regular: true, margin: 20 });
    // A narrow list leaves the room to its text, and its head still stands on one line with the other pane's.
    expect(paneLayout(window, 376)).toMatchObject({ width: 376, wide: false, regular: true, margin: SPACE.m });
  });
});
