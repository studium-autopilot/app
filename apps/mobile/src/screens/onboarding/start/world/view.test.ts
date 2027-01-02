import { describe, expect, it } from "vitest";
import { project } from "./camera";
import { shotOf } from "./shots";
import { BOX_HEIGHT, layersOf } from "./view";

describe("a solid's layers", () => {
  const frame = { width: 1180, height: 820, top: 24, bottom: 20, names: 220, large: false, wide: true };
  const { cam } = shotOf("semester", frame, { today: 2, lane: 0, words: 300 });

  it("lie close enough together that their edges show no teeth, on a road to the side as well", () => {
    for (const x of [0, 6.1, -6.1]) {
      const layers = layersOf(cam, x, 1, BOX_HEIGHT);
      const foot = project(cam, x, 1, 0);
      const next = project(cam, x, 1, BOX_HEIGHT / layers);
      // A point and a half is as much as an edge can jump without being seen to.
      expect([x, Math.hypot(next.x - foot.x, next.y - foot.y) < 1.75]).toEqual([x, true]);
    }
  });
});
