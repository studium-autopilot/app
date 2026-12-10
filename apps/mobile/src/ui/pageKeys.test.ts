import { describe, expect, it } from "vitest";
import { isBackKey, reviewKey, type KeyPlace, type PageKeyPress } from "./pageKeys";

const press = (key: string, more: Partial<PageKeyPress> = {}): PageKeyPress => ({ key, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, repeat: false, ...more });
const PAGE: KeyPlace = { editing: false, picker: false, typed: false, dialog: false };
const FIELD: KeyPlace = { editing: true, picker: false, typed: false, dialog: false };
const TYPED: KeyPlace = { editing: true, picker: false, typed: true, dialog: false };
const PICKER: KeyPlace = { editing: true, picker: true, typed: false, dialog: false };
const DIALOG: KeyPlace = { editing: false, picker: false, typed: false, dialog: true };

describe("going back by key in the Windows app (F10)", () => {
  it("takes Esc and Alt + Left, as the back swipe", () => {
    expect(isBackKey(press("Escape"), PAGE)).toBe(true);
    expect(isBackKey(press("ArrowLeft", { altKey: true }), PAGE)).toBe(true);
  });

  it("closes a sheet on Esc from its text field, as a Windows dialog cancels; leaves Esc to a date field and both to a dialog", () => {
    expect(isBackKey(press("Escape"), FIELD)).toBe(true);
    expect(isBackKey(press("ArrowLeft", { altKey: true }), FIELD)).toBe(true);
    expect(isBackKey(press("Escape"), PICKER)).toBe(false);
    expect(isBackKey(press("ArrowLeft", { altKey: true }), PICKER)).toBe(true);
    expect(isBackKey(press("Escape"), DIALOG)).toBe(false);
    expect(isBackKey(press("ArrowLeft", { altKey: true }), DIALOG)).toBe(false);
  });

  it("never drops typed text, and leaves Esc to an input method composing", () => {
    expect(isBackKey(press("Escape"), TYPED)).toBe(false);
    expect(isBackKey(press("ArrowLeft", { altKey: true }), TYPED)).toBe(false);
    expect(isBackKey(press("Escape", { isComposing: true }), FIELD)).toBe(false);
    expect(reviewKey(press(" ", { isComposing: true }), PAGE, { revealed: false, buttons: 4 })).toBeNull();
  });

  it("goes back once for a held key, and never for Left alone or with another modifier", () => {
    expect(isBackKey(press("Escape", { repeat: true }), PAGE)).toBe(false);
    expect(isBackKey(press("ArrowLeft"), PAGE)).toBe(false);
    expect(isBackKey(press("ArrowLeft", { altKey: true, shiftKey: true }), PAGE)).toBe(false);
    expect(isBackKey(press("ArrowLeft", { altKey: true, ctrlKey: true }), PAGE)).toBe(false);
    expect(isBackKey(press("Escape", { shiftKey: true }), PAGE)).toBe(false);
    expect(isBackKey(press("Backspace"), PAGE)).toBe(false);
  });
});

describe("a flashcard by key in the Windows app (F10)", () => {
  const question = { revealed: false, buttons: 4 };
  const answer = { revealed: true, buttons: 4 };

  it("shows the answer on Space, and rates with 1 to 4 once it shows", () => {
    expect(reviewKey(press(" "), PAGE, question)).toEqual({ kind: "reveal" });
    expect(reviewKey(press("1"), PAGE, answer)).toEqual({ kind: "rate", button: 0 });
    expect(reviewKey(press("3"), PAGE, answer)).toEqual({ kind: "rate", button: 2 });
    expect(reviewKey(press("4"), PAGE, answer)).toEqual({ kind: "rate", button: 3 });
  });

  it("rates nothing before the answer shows, and Üben's two buttons take 1 and 2 only", () => {
    expect(reviewKey(press("3"), PAGE, question)).toBeNull();
    expect(reviewKey(press("2"), PAGE, { revealed: true, buttons: 2 })).toEqual({ kind: "rate", button: 1 });
    expect(reviewKey(press("3"), PAGE, { revealed: true, buttons: 2 })).toBeNull();
    expect(reviewKey(press("0"), PAGE, answer)).toBeNull();
    expect(reviewKey(press("5"), PAGE, answer)).toBeNull();
  });

  it("takes nothing in a field or a dialog, with a modifier (Strg + 1) or held", () => {
    expect(reviewKey(press(" "), FIELD, question)).toBeNull();
    expect(reviewKey(press("1"), PICKER, answer)).toBeNull();
    expect(reviewKey(press("1"), DIALOG, answer)).toBeNull();
    expect(reviewKey(press("1", { ctrlKey: true }), PAGE, answer)).toBeNull();
    expect(reviewKey(press(" ", { repeat: true }), PAGE, question)).toBeNull();
    expect(reviewKey(press("Enter"), PAGE, question)).toBeNull();
  });
});
