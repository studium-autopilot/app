import { describe, expect, it } from "vitest";
import { headTop, layoutFor } from "./layout";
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

describe("layoutFor", () => {
  it("measures the columns on the page beside a sidebar, and an iPad's look on the window", () => {
    // A 12.9" iPad in portrait beside a narrow sidebar keeps its columns.
    expect(layoutFor(1024, 1, 0, 948)).toMatchObject({ width: 948, wide: true, regular: true });
    // An iPad mini's page is narrower than 700 pt there, and still no phone's.
    expect(layoutFor(744, 1, 0, 668)).toMatchObject({ width: 668, wide: false, regular: true, margin: 20 });
    expect(layoutFor(1366, 1)).toMatchObject({ width: 1366, wide: true });
  });
});
