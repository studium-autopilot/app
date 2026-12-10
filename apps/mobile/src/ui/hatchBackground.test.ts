import { describe, expect, it } from "vitest";
import { hatchBackground } from "./hatchBackground";

describe("hatchBackground", () => {
  it("repeats a tile of one step with lines rising to the right", () => {
    const hatch = hatchBackground("#dbe0e9", 6);
    expect(hatch.backgroundSize).toBe("6px 6px");
    expect(hatch.backgroundRepeat).toBe("repeat");
    expect(hatch.backgroundImage.startsWith("linear-gradient(135deg, #dbe0e9 0%,")).toBe(true);
  });

  it("draws its lines 1 pt wide, at the diagonal's start and middle, so they meet the next tile's", () => {
    for (const step of [3, 4, 5, 6]) {
      const stops = [...hatchBackground("#000000", step).backgroundImage.matchAll(/(#000000|transparent) ([\d.]+)%/g)].map((m) => [m[1], Number(m[2])] as const);
      const line = 100 / (step * Math.SQRT2);
      expect(stops.map(([colour]) => colour)).toEqual(["#000000", "#000000", "transparent", "transparent", "#000000", "#000000", "transparent", "transparent"]);
      // Each line is 1 pt across: its share of the diagonal, step·√2 points long.
      expect(stops[1]?.[1]).toBeCloseTo(line, 1);
      expect(stops[4]?.[1]).toBe(50);
      expect((stops[5]?.[1] ?? 0) - 50).toBeCloseTo(line, 1);
      expect(stops[7]?.[1]).toBe(100);
    }
  });
});
