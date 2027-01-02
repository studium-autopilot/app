import { describe, expect, it } from "vitest";
import { lightAt } from "../scene/light";
import { layersOf } from "../scene/drawing";
import { castleHillShapes, castleShapes, castleTreeShapes } from "./castleShapes";
import { frontShapes } from "./frontShapes";
import { rowTo } from "./houses";
import { willowShapes } from "./willowShapes";

const noon = lightAt({ altitude: 40, rising: true });
const night = lightAt({ altitude: -20, rising: false });
/** An iPhone's card and a wide window's, each with its church. */
const SIZES = [
  [
    { width: 300, height: 170, s: 0.94, ground: 170, left: 36 },
    { width: 357, height: 170, s: 0.58, ground: 157, left: 145 },
  ],
  [
    { width: 1060, height: 152, s: 1.3, ground: 152, left: 118 },
    { width: 1240, height: 152, s: 0.8, ground: 134, left: 527 },
  ],
] as const;

describe("the Neckarfront", () => {
  it("is drawn with whole paths in every size, light and month", () => {
    for (const [front, church] of SIZES)
      for (const light of [noon, night])
        for (const month of [1, 4, 7, 10, 12]) {
          const shapes = [
            ...castleHillShapes(front, light, month),
            ...castleShapes(front, light, month),
            ...castleTreeShapes(front, light, month),
            ...frontShapes(front, light, month, church),
            ...willowShapes(front, light, month, "willow", [-12, 25, 9]),
          ];
          expect(new Set(shapes.map(({ key }) => key)).size).toBe(shapes.length);
          for (const { key, d } of shapes) expect(d, key).toMatch(/^M(?!.*(NaN|undefined|Infinity))/);
          // Nothing in it moves, so it is one layer.
          expect(layersOf(shapes)).toHaveLength(1);
        }
  });

  it("stands shoulder to shoulder, on a wide window too, and never twice the same beside each other", () => {
    for (const [units, church] of [
      [280, [140, 230]],
      [720, [320, 410]],
      [1100, [500, 590]],
    ] as const) {
      const row = rowTo(units, church);
      row.slice(1).forEach((house, i) => {
        const before = row[i]!;
        expect(house.x - before.x - before.w, `gap at ${units}`).toBeLessThan(4);
        expect(house.x).toBeGreaterThanOrEqual(before.x + before.w);
        expect([house.w, house.h, house.wall]).not.toEqual([before.w, before.h, before.wall]);
      });
      expect(new Set(row.map(({ i }) => i)).size).toBe(row.length);
    }
  });

  it("has snow on its roofs in January, and none in November", () => {
    const tiles = (month: number) => castleShapes(SIZES[0][0], noon, month).find(({ key }) => key === "wingRoof")?.fill;
    expect(tiles(11)).toBe(tiles(7));
    expect(tiles(1)).not.toBe(tiles(7));
  });
});
