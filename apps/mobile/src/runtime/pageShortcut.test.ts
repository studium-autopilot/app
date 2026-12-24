import { describe, expect, it } from "vitest";
import { pageShortcut } from "./pageKeys";

const press = (key: string, over: object = {}) =>
  ({ key, ctrlKey: true, altKey: false, shiftKey: false, metaKey: false, repeat: false, ...over }) as const;
const PAGE = { editing: false, picker: false, typed: false, dialog: false };

describe("pageShortcut", () => {
  it("reads Ctrl + 1 to 9, K and B", () => {
    expect(pageShortcut(press("1"), PAGE)).toEqual({ kind: "page", index: 0 });
    expect(pageShortcut(press("9"), PAGE)).toEqual({ kind: "page", index: 8 });
    expect(pageShortcut(press("k"), PAGE)).toEqual({ kind: "search" });
    expect(pageShortcut(press("B"), PAGE)).toEqual({ kind: "sidebar" });
  });

  it("leaves the zoom, typed characters and a held key alone", () => {
    for (const key of ["0", "+", "-", "r", "F5"]) expect(pageShortcut(press(key), PAGE), key).toBeNull();
    expect(pageShortcut(press("1", { ctrlKey: false }), PAGE)).toBeNull();
    // AltGr on a German keyboard.
    expect(pageShortcut(press("2", { altKey: true }), PAGE)).toBeNull();
    expect(pageShortcut(press("2", { shiftKey: true }), PAGE)).toBeNull();
    expect(pageShortcut(press("2", { repeat: true }), PAGE)).toBeNull();
  });

  it("does nothing while a dialog is open", () => {
    expect(pageShortcut(press("1"), { ...PAGE, dialog: true })).toBeNull();
  });
});
