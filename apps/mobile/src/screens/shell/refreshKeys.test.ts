import { describe, expect, it } from "vitest";
import { isRefreshKey, type KeyPress } from "./refreshKeys";

/** A press on a US or German layout, where the key in R's place types R. */
const press = (key: string, mods: Partial<Omit<KeyPress, "key">> = {}): KeyPress => ({
  key,
  code: /^[a-z]$/i.test(key) ? `Key${key.toUpperCase()}` : key,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  ...mods,
});

describe("the Windows app's refresh keys", () => {
  it("are the keys a browser reloads with: F5 and Ctrl+R, with Shift or Ctrl too", () => {
    expect(isRefreshKey(press("F5"))).toBe(true);
    expect(isRefreshKey(press("F5", { ctrlKey: true }))).toBe(true);
    expect(isRefreshKey(press("r", { ctrlKey: true }))).toBe(true);
    // Ctrl+Shift+R reports the capital letter.
    expect(isRefreshKey(press("R", { ctrlKey: true }))).toBe(true);
  });

  it("take Ctrl and the key in R's place on a layout without Latin letters (Russian: к)", () => {
    expect(isRefreshKey(press("к", { ctrlKey: true, code: "KeyR" }))).toBe(true);
    expect(isRefreshKey(press("К", { ctrlKey: true, code: "KeyR" }))).toBe(true);
    // Greek: ρ.
    expect(isRefreshKey(press("ρ", { ctrlKey: true, code: "KeyR" }))).toBe(true);
    expect(isRefreshKey(press("к", { code: "KeyR" }))).toBe(false);
    expect(isRefreshKey(press("а", { ctrlKey: true, code: "KeyF" }))).toBe(false);
  });

  it("follow the letter where the layout types one: Dvorak's R, not the key in R's place, which types P there", () => {
    expect(isRefreshKey(press("r", { ctrlKey: true, code: "KeyO" }))).toBe(true);
    expect(isRefreshKey(press("p", { ctrlKey: true, code: "KeyR" }))).toBe(false);
  });

  it("leave typing alone: R without Ctrl, AltGr (Ctrl+Alt) and other keys", () => {
    expect(isRefreshKey(press("r"))).toBe(false);
    expect(isRefreshKey(press("R"))).toBe(false);
    expect(isRefreshKey(press("r", { ctrlKey: true, altKey: true }))).toBe(false);
    expect(isRefreshKey(press("к", { ctrlKey: true, altKey: true, code: "KeyR" }))).toBe(false);
    expect(isRefreshKey(press("F5", { altKey: true }))).toBe(false);
    expect(isRefreshKey(press("F4"))).toBe(false);
    expect(isRefreshKey(press("s", { ctrlKey: true }))).toBe(false);
  });
});
