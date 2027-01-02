import { describe, expect, it } from "vitest";
import { atRest } from "./atRest";
import { planeMatrix } from "./camera";
import { shotOf } from "./shots";
import { drawSide, hullOf, outlineOf } from "./sides";
import { skiaInNode } from "./skiaInNode";

const frame = { width: 600, height: 400, top: 24, bottom: 20, names: 220, large: false, wide: true };
const { cam } = shotOf("semester", frame, { today: 2, lane: 0, words: 180 });
const view = atRest(frame, cam, {});
const TILE = { x: 100, y: -220, width: 96, height: 90 };
const ROUND = 7;

describe("a solid's side", () => {
  it("is the smallest shape around everything its outline passes over", () => {
    const square = [0, 2, 4].flatMap((x) => [0, 2, 4].map((y) => ({ x, y })));
    const hull = hullOf(square);
    expect(hull).toHaveLength(4);
    for (const corner of [0, 4].flatMap((x) => [0, 4].map((y) => ({ x, y })))) expect(hull).toContainEqual(corner);
  });

  it("covers what the outline covers when it is laid over itself from the ground to the top", async () => {
    const api = await skiaInNode();
    const paint = api.Paint();
    paint.setColor(api.Color("#000000"));
    const drawn = (
      draw: (canvas: ReturnType<NonNullable<ReturnType<typeof api.Surface.Make>>["getCanvas"]>) => void,
    ) => {
      const surface = api.Surface.Make(frame.width, frame.height);
      if (!surface) throw new Error("no surface");
      draw(surface.getCanvas());
      surface.flush();
      return surface.makeImageSnapshot().readPixels() as Uint8Array;
    };
    // Beside the road as well, where it is seen slanting.
    for (const x of [0, 6.1]) {
      const outline = outlineOf({ ...TILE, left: ROUND, right: ROUND });
      const one = drawn((canvas) =>
        drawSide(canvas, api.PathBuilder.Make(), paint, view, { outline, x, y: 0, from: 0.05, to: 0.22 }),
      );
      const many = drawn((canvas) => {
        for (let i = 0; i <= 200; i++) {
          canvas.save();
          canvas.concat(planeMatrix(cam, 0.05 + (0.17 * i) / 200, x, 0));
          canvas.drawRRect({ rect: TILE, rx: ROUND, ry: ROUND }, paint);
          canvas.restore();
        }
      });
      const inside = (pixels: Uint8Array, at: number) => (pixels[at * 4 + 3] ?? 0) > 127;
      const all = Array.from({ length: frame.width * frame.height }, (_, at) => at);
      expect(all.filter((at) => inside(many, at)).length).toBeGreaterThan(500);
      // They differ by a pixel along the edge at most, where the outline laid over itself adds up.
      const beyond = all.filter((at) => {
        const around = [at - 1, at + 1, at - frame.width, at + frame.width].map((next) => inside(many, next));
        return inside(one, at) !== inside(many, at) && new Set(around).size === 1;
      });
      expect(beyond).toEqual([]);
    }
  });
});
