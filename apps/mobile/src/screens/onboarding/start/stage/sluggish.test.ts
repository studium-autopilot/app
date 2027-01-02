import { describe, expect, it } from "vitest";
import { lateness } from "./sluggish";

/** How long it takes until it is said that the screen can't keep up, in ms, with these pauses between what is said; null for never. */
function saidAfter(pauses: readonly number[]): number | null {
  const late = lateness();
  let now = 1000;
  late(now);
  for (const pause of pauses) if (late((now += pause))) return now - 1000;
  return null;
}

/** As recorded over a remote desktop: each picture said up to four times, now and then two close together, then a long wait. */
const REMOTE = [
  ...[0.5, 0.9, 0.2, 283, 0.6, 13, 0.5, 239, 0.4, 0.1, 0.1, 248, 1.4, 0.2, 0.1, 239, 0.6, 0.1, 0.1, 26, 0.3, 234, 0.5],
  ...[240, 0.4, 238, 0.2],
];

describe("a screen that can't keep up", () => {
  it("is known within a second and a half, as over a remote desktop", () => {
    expect(saidAfter(REMOTE)).toBeLessThan(1500);
  });

  it("isn't taken for one that hiccups, or whose road rests between two ways", () => {
    expect(saidAfter([31, 220, 31, 180, 190, 31, 240, 31])).toBe(null);
    expect(saidAfter([2000, 1500, 4000, 900, 1200, 3000])).toBe(null);
  });

  it("isn't a phone's 30 pictures a second", () => {
    expect(saidAfter(Array.from({ length: 400 }, (_, i) => (i % 2 ? 34 : 0.3)))).toBe(null);
  });
});
