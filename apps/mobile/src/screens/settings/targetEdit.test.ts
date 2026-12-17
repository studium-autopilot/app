import { describe, expect, it } from "vitest";
import { targetEdit } from "./targetEdit";

describe("targetEdit", () => {
  it("leaves a Zielnote off the scale stored when the sheet, which showed it empty, is saved untouched", () => {
    // A Zielnote of 10 Punkte, then a degree in German grades: the sheet shows nothing and saves nothing.
    expect(targetEdit(undefined, { kind: "empty" })).toBeNull();
  });

  it("compares with what the sheet showed at opening, not with a Zielnote that came back on the scale while it was open", () => {
    // Opened empty (10 Punkte hidden in a German degree); another device switches back to the Nebenfach before Sichern. The live
    // value is now 10, but the sheet compares with what it showed: nothing to write, so the 10 survives.
    const shown = undefined;
    const live = 10;
    expect(targetEdit(shown, { kind: "empty" })).toBeNull();
    expect(targetEdit(live, { kind: "empty" })).toEqual({ value: undefined });
  });

  it("writes a new grade, removes one the student emptied, and writes nothing unchanged or invalid", () => {
    expect(targetEdit(undefined, { kind: "grade", value: 2 })).toEqual({ value: 2 });
    expect(targetEdit(2, { kind: "grade", value: 1.7 })).toEqual({ value: 1.7 });
    expect(targetEdit(2, { kind: "empty" })).toEqual({ value: undefined });
    expect(targetEdit(2, { kind: "grade", value: 2 })).toBeNull();
    expect(targetEdit(2, { kind: "invalid" })).toBeNull();
  });
});
