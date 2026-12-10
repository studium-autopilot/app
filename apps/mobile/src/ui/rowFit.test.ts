import { describe, expect, it } from "vitest";
import { fitRows } from "./rowFit";

/** Twelve deadlines of about 48 pt (66 with a two-line title), as in the panel beside the week on Philip's iPad, 18:09. */
const BOTTOMS = [66, 114, 162, 210, 258, 306, 372, 420, 468, 534, 582, 630];

describe("fitRows", () => {
  it("shows all rows when they fit", () => {
    expect(fitRows(BOTTOMS, 640, 48)).toBe(12);
    expect(fitRows([], 100, 48)).toBe(0);
  });

  it("keeps the panel beside the week to the rows that fit whole, with room for the row naming the rest (all twelve ran under ≡, 18:09)", () => {
    // 520 pt for the list: nine rows end at 468, and 468 + 48 leaves the "3 weitere Fristen" row room.
    expect(fitRows(BOTTOMS, 520, 48)).toBe(9);
    // One point less and the ninth row has to give way to it.
    expect(fitRows(BOTTOMS, 515, 48)).toBe(8);
  });

  it("shows only the row naming the rest when not even one row fits beside it", () => {
    expect(fitRows(BOTTOMS, 60, 48)).toBe(0);
  });
});
