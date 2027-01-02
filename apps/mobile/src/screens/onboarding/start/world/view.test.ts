import { describe, expect, it } from "vitest";
import { project } from "./camera";
import { shotOf } from "./shots";
import { BOX_HEIGHT, layersOf } from "./view";

describe("a solid's layers", () => {
  const frame = { width: 1180, height: 820, top: 24, bottom: 20, names: 220, large: false, wide: true };
  const { cam } = shotOf("semester", frame, { today: 2, lane: 0, words: 300 });
  /** The semesters before and after the student's, beside their own road. */
  const BESIDE = [-6.1, 6.1];

  it("lie close enough together that a slanting edge shows no teeth, on the roads beside as well", () => {
    for (const x of [0, ...BESIDE]) {
      const layers = layersOf(cam, x, 1, BOX_HEIGHT);
      const foot = project(cam, x + 2.5, 1, 0);
      const next = project(cam, x + 2.5, 1, BOX_HEIGHT / layers);
      // A point and a half is as much as an edge can jump without being seen to.
      expect(Math.hypot(next.x - foot.x, next.y - foot.y)).toBeLessThan(1.7);
    }
  });

  it("are no more than the road ahead needs", () => {
    for (const x of BESIDE) expect(layersOf(cam, x, 1, BOX_HEIGHT)).toBeGreaterThan(layersOf(cam, 0, 1, BOX_HEIGHT));
  });
});
