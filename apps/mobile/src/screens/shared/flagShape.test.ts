import { expect, it } from "vitest";
import { clothOf, clothText, flagShape } from "./flagShape";

it("gives each kind the shape it has on the river, all within the row's block", () => {
  expect(["deadline", "exam", "event"].map(flagShape)).toEqual(["pennant", "swallowtail", "banner"]);
  for (const shape of ["pennant", "swallowtail", "banner"] as const) {
    const numbers = (clothOf(shape, 49, 32).match(/[\d.]+/g) ?? []).map(Number);
    expect(Math.max(...numbers)).toBeLessThanOrEqual(49);
    expect(Math.min(...numbers)).toBeGreaterThan(0);
  }
  expect(clothText(50)).toBeGreaterThan(36);
});
