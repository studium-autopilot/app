import { describe, expect, it } from "vitest";
import { paceOf, SMOOTH } from "./pace";

/** A computer whose frame takes as long as its pixels do, and the very first one much longer. */
const computer = (perPixel: number) => {
  let first = true;
  return (_: number, density: number) => {
    const took = perPixel * density * density + (first ? 900 : 0);
    first = false;
    return took;
  };
};

describe("how finely the ground is drawn", () => {
  it("is as fine as the screen where that is fast enough, whatever the first picture took", () => {
    expect(paceOf([1, 2, 3], 2, computer(4))).toEqual({ density: 2, took: 16 });
  });
  it("is half as fine where only that is fast enough", () => {
    expect(paceOf([1, 2, 3], 2, computer(15))).toEqual({ density: 1, took: 15 });
  });
  it("says when nothing is", () => {
    expect(paceOf([1, 2, 3], 2, computer(90)).took).toBeGreaterThan(SMOOTH);
    expect(paceOf([1, 2, 3], 1, computer(90)).took).toBe(90);
  });
});
