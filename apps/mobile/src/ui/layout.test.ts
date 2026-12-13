import { describe, expect, it } from "vitest";
import { headTop } from "./layout";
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
