import { describe, expect, it } from "vitest";
import { targetEdit } from "./targetEdit";

describe("targetEdit", () => {
  it("leaves a Zielnote off the scale stored when the sheet, which showed it empty, is saved untouched", () => {
    // A Zielnote of 10 Punkte, then a degree in German grades: the sheet shows nothing and saves nothing.
    expect(targetEdit(undefined, { kind: "empty" })).toBeNull();
  });

  it("writes a new grade, removes one the student emptied, and writes nothing unchanged or invalid", () => {
    expect(targetEdit(undefined, { kind: "grade", value: 2 })).toEqual({ value: 2 });
    expect(targetEdit(2, { kind: "grade", value: 1.7 })).toEqual({ value: 1.7 });
    expect(targetEdit(2, { kind: "empty" })).toEqual({ value: undefined });
    expect(targetEdit(2, { kind: "grade", value: 2 })).toBeNull();
    expect(targetEdit(2, { kind: "invalid" })).toBeNull();
  });
});
