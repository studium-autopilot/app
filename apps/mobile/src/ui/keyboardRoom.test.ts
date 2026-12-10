import { describe, expect, it } from "vitest";
import { keyboardAvoidance, nudgedInset, staleKeyboardRoom } from "./keyboardRoom";

describe("staleKeyboardRoom", () => {
  it("finds the room a keyboard left under Heute with no field focused stale (760 pt of empty page, 18.11.)", () => {
    expect(staleKeyboardRoom({ inset: 760, own: 0, keyboard: false })).toBe(true);
    expect(staleKeyboardRoom({ inset: 760, own: 0.01, keyboard: false })).toBe(true);
  });

  it("keeps the room while a keyboard of the app is up: a field has focus", () => {
    expect(staleKeyboardRoom({ inset: 420, own: 0, keyboard: true })).toBe(false);
  });

  it("leaves a page alone that holds only its own inset", () => {
    expect(staleKeyboardRoom({ inset: 0, own: 0, keyboard: false })).toBe(false);
    expect(staleKeyboardRoom({ inset: 0.01, own: 0.01, keyboard: false })).toBe(false);
  });
});

describe("nudgedInset", () => {
  it("always differs from the inset committed, so two nudges in one batch set one value instead of cancelling out", () => {
    for (const committed of [0, nudgedInset(0)]) {
      const first = nudgedInset(committed);
      expect(first).not.toBe(committed);
      expect(nudgedInset(committed)).toBe(first);
    }
  });
});

describe("room for Android's keyboard", () => {
  it("pads on Android for a page with fields only", () => {
    expect(keyboardAvoidance("android", true)).toBe("padding");
    expect(keyboardAvoidance("android", false)).toBeNull();
    expect(keyboardAvoidance("ios", true)).toBeNull();
    expect(keyboardAvoidance("web", true)).toBeNull();
  });
});
