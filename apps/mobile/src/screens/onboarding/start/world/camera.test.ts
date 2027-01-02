import { describe, expect, it } from "vitest";
import { groundAt, horizonOf, PER_UNIT, planeMatrix, project, type Camera } from "./camera";

const ROAD: Camera = { tx: 2.5, ty: 1, px: 195, py: 600, dist: 6, pitch: 24, focal: 500 };
const ABOVE: Camera = { ...ROAD, pitch: 90, dist: 8 };

/** A point recorded on the page, through the matrix a canvas takes. */
function through(matrix: readonly number[], x: number, y: number) {
  const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0, g = 0, h = 0, i = 0] = matrix;
  const w = g * x + h * y + i;
  return { x: (a * x + b * y + c) / w, y: (d * x + e * y + f) / w };
}

describe("the camera", () => {
  it.each([ROAD, ABOVE])("lays a recorded page where single points of it are projected to", (cam) => {
    for (const [x, y, z] of [
      [0, 0, 0],
      [3.2, 2.5, 0],
      [5, 9, 0.3],
    ] as const) {
      const page = through(planeMatrix(cam, z, 1, 0.5), (x - 1) * PER_UNIT, -(y - 0.5) * PER_UNIT);
      const point = project(cam, x, y, z);
      expect(page.x).toBeCloseTo(point.x, 6);
      expect(page.y).toBeCloseTo(point.y, 6);
    }
  });

  it("finds the ground under a finger again", () => {
    const at = project(ROAD, 4.2, 3.7, 0);
    const ground = groundAt(ROAD, at.x, at.y);
    expect(ground.x).toBeCloseTo(4.2, 6);
    expect(ground.y).toBeCloseTo(3.7, 6);
  });

  it("draws to scale from straight above", () => {
    const [near, far] = [project(ABOVE, 1, 0, 0), project(ABOVE, 1, 4, 0)];
    expect(near.scale).toBeCloseTo(ABOVE.focal / ABOVE.dist, 6);
    expect(near.y - far.y).toBeCloseTo((4 * ABOVE.focal) / ABOVE.dist, 6);
  });

  it("has all ground under the horizon", () => {
    expect(project(ROAD, 2, 5000, 0).y).toBeGreaterThan(horizonOf(ROAD));
    expect(horizonOf(ABOVE)).toBeLessThan(-10_000);
  });
});
