import { describe, expect, it } from "vitest";
import { lateness } from "./sluggish";

/** After which of these pauses between pictures, in ms, it is said that the screen can't keep up; null for never. */
function saidAfter(pauses: readonly number[]): number | null {
  const late = lateness();
  let now = 1000;
  late(now);
  for (const [i, pause] of pauses.entries()) if (late((now += pause))) return i + 1;
  return null;
}

describe("a screen that can't keep up", () => {
  it("is known after the fifth late picture in a row, as over a remote desktop", () => {
    expect(saidAfter([31, 31, 207, 209, 208, 202, 196, 218])).toBe(7);
  });

  it("isn't taken for one that hiccups, or whose road rests between two ways", () => {
    expect(saidAfter([31, 220, 31, 180, 190, 31, 240, 31])).toBe(null);
    expect(saidAfter([2000, 1500, 4000, 900, 1200, 3000])).toBe(null);
  });

  it("isn't a phone's 30 pictures a second", () => {
    expect(saidAfter(Array.from({ length: 200 }, () => 34))).toBe(null);
  });
});
