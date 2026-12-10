import { describe, expect, it } from "vitest";
import { dismissedByHand } from "./sheetDismiss";

describe("a sheet's dismissal", () => {
  it("is called by hand on Android and the web once the sheet closes, where Modal.onDismiss never fires", () => {
    expect(dismissedByHand("android", true, false)).toBe(true);
    expect(dismissedByHand("web", true, false)).toBe(true);
  });

  it("is left to Modal.onDismiss on iOS, so a route never opens twice", () => {
    expect(dismissedByHand("ios", true, false)).toBe(false);
  });

  it("isn't called while the sheet stays open or stays closed", () => {
    expect(dismissedByHand("android", false, false)).toBe(false);
    expect(dismissedByHand("android", true, true)).toBe(false);
    expect(dismissedByHand("android", false, true)).toBe(false);
  });
});
