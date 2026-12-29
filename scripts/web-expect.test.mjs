import { describe, expect, it } from "vitest";
import { checkOf, holds, wholeIn } from "./web-expect.mjs";

describe("--expect-in-view", () => {
  const window = { left: 0, top: 0, right: 400, bottom: 800 };
  const box = (left, top) => ({ left, top, right: left + 100, bottom: top + 20 });

  it("takes only what stands whole inside the window and everything that clips it", () => {
    expect(wholeIn(box(0, 0), [window])).toBe(true);
    expect(wholeIn(box(0, 790), [window])).toBe(false);
    // The page beside the one in sight, and a line under a clipped edge.
    expect(wholeIn(box(400, 100), [window])).toBe(false);
    expect(wholeIn(box(0, 100), [window, { left: 0, top: 0, right: 400, bottom: 110 }])).toBe(false);
    expect(wholeIn({ left: 5, top: 5, right: 5, bottom: 5 }, [window])).toBe(false);
  });

  it("compares a whole name, where the text's check takes a part of one", () => {
    const texts = ["So 1., 0 Termine, vorlesungsfrei"];
    expect(holds(checkOf("expect-in-view", "vorlesungsfrei"), texts)).toBe(false);
    expect(holds(checkOf("expect-in-view", "vorlesungsfrei"), [...texts, "vor\u00adlesungsfrei"])).toBe(true);
    expect(holds(checkOf("expect", "vorlesungsfrei"), texts)).toBe(true);
  });
});
