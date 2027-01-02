import type { SkCanvas } from "@shopify/react-native-skia";
import { horizonOf } from "./camera";
import type { WorldPaints } from "./paints";
import type { WorldView } from "./view";

/** Where the sky ends, which covers everything above it. */
export function skyline(view: WorldView): number {
  "worklet";
  const horizon = horizonOf(view.cam) - 6;
  // Where the page has words over the ground, they are what it runs in under.
  const names = view.under * view.names + horizon * (1 - view.names);
  const words = view.lid * view.lidded + horizon * (1 - view.lidded);
  return Math.max(horizon, view.names > 0 ? names : horizon, view.lidded > 0 ? words : horizon);
}

/** The sky and Tübingen under it, standing on the horizon; the road's haze lies before both. */
function drawSky(canvas: SkCanvas, paints: WorldPaints, view: WorldView): void {
  "worklet";
  const { town, heavens } = paints;
  const foot = horizonOf(view.cam) - 4;
  if (view.sky < 0.01 || foot + town.front.foot < 0) return;
  canvas.save();
  canvas.translate(0, foot - town.sky);
  canvas.scale(1, town.sky);
  heavens.setAlphaf(view.sky);
  canvas.drawRect({ x: 0, y: 0, width: view.width, height: 1 }, heavens);
  canvas.restore();
  paints.flat.setAlphaf(view.sky);
  const { above, front } = town;
  const over = view.aside * 0.35;
  canvas.drawImageRect(
    above.image,
    above.whole,
    { x: -above.over + over, y: foot - above.height, width: view.width + 2 * above.over, height: above.height },
    paints.flat,
  );
  canvas.drawImageRect(
    front.image,
    front.whole,
    {
      x: -front.over + view.aside,
      y: foot - front.height + front.foot,
      width: view.width + 2 * front.over,
      height: front.height,
    },
    paints.flat,
  );
  paints.flat.setAlphaf(1);
}

/** The haze the road runs into: the page's own colour, so there is no line where the ground ends. */
export function drawHaze(canvas: SkCanvas, paints: WorldPaints, view: WorldView): void {
  "worklet";
  if (view.haze < 0.01) return;
  const { names, lidded } = view;
  const horizon = horizonOf(view.cam);
  // To the river the road can be seen; without it the ground just ends in the haze.
  const room = Math.max(60, (view.cam.py - horizon) * (0.8 - 0.36 * view.sky));
  const top = skyline(view);
  // Under words the ground is gone at once; under the sky it goes far off.
  const near = Math.max(names, lidded);
  const tall = near > 0 ? 34 * near + Math.min(room, view.height) * (1 - near) : room;
  if (top > view.height) return;
  if (top > 0) canvas.drawRect({ x: 0, y: 0, width: view.width, height: top + 1 }, paints.sky);
  canvas.save();
  canvas.translate(0, top);
  canvas.scale(1, tall);
  canvas.drawRect({ x: 0, y: 0, width: view.width, height: 1 }, paints.haze);
  canvas.restore();
  drawSky(canvas, paints, view);
  if (names < 0.02) return;
  // At the foot the rows run out under the choice of degrees, as they do under the title.
  // Below the choice there is nothing left of them.
  const floor = view.foot * 0.3;
  paints.sky.setAlphaf(names);
  canvas.drawRect({ x: 0, y: view.height - floor, width: view.width, height: floor }, paints.sky);
  paints.sky.setAlphaf(1);
  paints.haze.setAlphaf(names);
  canvas.save();
  canvas.translate(0, view.height - floor);
  canvas.scale(1, floor - view.foot);
  canvas.drawRect({ x: 0, y: 0, width: view.width, height: 1 }, paints.haze);
  canvas.restore();
  paints.haze.setAlphaf(1);
}
