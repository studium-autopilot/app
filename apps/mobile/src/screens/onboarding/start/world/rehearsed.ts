import type { SkCanvas } from "@shopify/react-native-skia";
import { drawRoad } from "./drawRoad";
import type { WorldPaints } from "./paints";
import { drawHaze, skyline } from "./sky";
import type { Lane } from "./useWorld";
import { plane, type WorldView } from "./view";

/** The road's own first picture, drawn unseen before it flies in: until then it lies under the screen, where nothing is drawn. */
export const FIRST = -1;
/** How many pictures `rehearse` goes through. */
export const ACTS = 6;

/** Skia takes letters from its atlas up to 324 pixels and draws larger ones as paths: this many points are more on every screen. */
const LARGE = 170;

/**
 * What the acts before it leave out: letters as large as a week's word gets at the screen's foot, keys whose corners have closed,
 * circles, a layer, and what lies straight under the camera as Heute begins. Each has a shader of its own.
 */
function drawParts(canvas: SkCanvas, paints: WorldPaints, view: WorldView): void {
  "worklet";
  const { cam } = view;
  const y = Math.round(view.height * 0.8);
  // The word is 0.58 units large: from this near it stands on the screen as large as asked for.
  const from = (size: number) => ({
    ...view,
    cam: { ...cam, tx: 0, ty: 0, px: 20, py: y, dist: (cam.focal * 0.58) / size },
  });
  for (const size of [LARGE, LARGE * 2]) {
    plane(canvas, from(size), 0, 0, 0);
    canvas.drawText("Frei.", 0, 0, paints.word, paints.wordFont);
    canvas.restore();
  }
  plane(canvas, from(40), 0, 0, 0);
  canvas.drawCircle(50, -50, 9, paints.ring);
  canvas.drawCircle(80, -50, 4, paints.number);
  canvas.drawRect({ x: 100, y: -80, width: 60, height: 40 }, paints.number);
  canvas.restore();
  const round = { rect: { x: 20, y, width: 60, height: 40 }, rx: 3, ry: 3 };
  canvas.drawRRect(round, paints.number);
  canvas.drawRRect({ ...round, rx: 6, ry: 9 }, paints.number);
  canvas.drawRRect({ ...round, rx: 6, ry: 9 }, paints.ring);
  canvas.drawText("Mo", 90, y, paints.name, paints.dayFont);
  canvas.drawRect({ x: 130, y, width: 40, height: 20 }, paints.sky);
  canvas.saveLayer(paints.sky);
  canvas.drawRRect(round, paints.number);
  canvas.restore();
}

/** The coming pictures, one by one: the keys joining, the programmes, one of them chosen, the weeks' hours, their way into Heute. */
function actOf(view: WorldView, act: number): WorldView {
  "worklet";
  if (act === FIRST)
    return { ...view, cam: { ...view.cam, py: view.height * 0.86, pitch: 33 }, open: 1, boxes: 5, sky: 1, flags: 1 };
  if (act === 1) return { ...view, names: 0.4 };
  if (act === 2) return { ...view, names: 0.9 };
  if (act === 3) return { ...view, names: 1, press: { on: "row", at: 1, column: 0 }, down: 0.5 };
  if (act === 4) return { ...view, names: 0.7, lit: 0.6, chosen: 2 };
  if (act === 5) return { ...view, open: 0.5 };
  return { ...view, open: 1 };
}

/**
 * A picture that comes later, drawn where the sky covers it a moment later: small, over the horizon. Not in a layer of its own, for
 * which Metal would make other pipelines than for the screen.
 */
export function rehearsed(canvas: SkCanvas, lane: Lane, paints: WorldPaints, view: WorldView, act: number): void {
  "worklet";
  const sky = Math.min(view.height, skyline(view)) - 2;
  if (sky < 80) return;
  const coming = actOf(view, act);
  const small = sky / view.height;
  canvas.save();
  canvas.clipRect({ x: 0, y: 0, width: view.width, height: sky }, 1, false);
  if (act === ACTS) drawParts(canvas, paints, { ...coming, height: sky });
  canvas.scale(small, small);
  drawRoad(canvas, lane.art, paints, coming, lane.x);
  drawHaze(canvas, paints, coming);
  canvas.restore();
  // Under the first picture there is no sky yet that would cover it.
  canvas.drawRect({ x: 0, y: 0, width: view.width, height: sky + 1 }, paints.sky);
}
