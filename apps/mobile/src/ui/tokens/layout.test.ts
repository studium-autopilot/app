import { describe, expect, it } from "vitest";
import { headTop, layoutFor, paneLayout } from "./layout";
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

describe("paneLayout", () => {
  it("measures the columns on the pane, and an iPad's look on the window", () => {
    const window = layoutFor(1376, 1);
    expect(window).toMatchObject({ width: 1376, wide: true });
    expect(paneLayout(window, 992)).toMatchObject({ width: 992, wide: false, regular: true, margin: 20 });
    // A narrow list leaves the room to its text, and its head still stands on one line with the other pane's.
    expect(paneLayout(window, 376)).toMatchObject({ width: 376, wide: false, regular: true, margin: SPACE.m });
  });
});
