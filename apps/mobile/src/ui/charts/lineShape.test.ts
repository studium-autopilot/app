import { describe, expect, it } from "vitest";
import { linePieces, lineSpots } from "./lineShape";

describe("lineSpots", () => {
  it("runs from the least value at the foot to the largest at the top", () =>
    expect(lineSpots([60, 70, 65], 300, 100)).toEqual([
      { x: 50, y: 100 },
      { x: 150, y: 0 },
      { x: 250, y: 50 },
    ]));
  it("lays equal values halfway up", () => expect(lineSpots([5, 5], 100, 40).map((s) => s.y)).toEqual([20, 20]));
});

describe("linePieces", () => {
  it("lays a bar between two points, turned about its middle", () => {
    const [piece] = linePieces(
      [
        { x: 0, y: 40 },
        { x: 30, y: 0 },
      ],
      2,
    );
    expect(piece).toMatchObject({ width: 50, left: -10, top: 19 });
    expect(piece!.angle).toBeCloseTo(-53.13, 1);
  });
  it("draws nothing for one point", () => expect(linePieces([{ x: 1, y: 1 }], 2)).toEqual([]));
});
