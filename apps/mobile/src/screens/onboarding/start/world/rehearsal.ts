import type { SkCanvas } from "@shopify/react-native-skia";
import { scheduleOnUI } from "react-native-worklets";
import { drawRoad } from "./drawRoad";
import type { WorldPaints } from "./paints";
import { drawHaze, skyline } from "./sky";
import type { Lane, World } from "./useWorld";
import { plane, type WorldView } from "./view";

/** The road's own first picture, drawn unseen before it flies in: until then it lies under the screen, where nothing is drawn. */
export const FIRST = -1;
/** How many pictures `rehearse` goes through, how long after each other, and how long the road has to lie still before one. */
export const ACTS = 6;
const ACT = 150;
const QUIET = 420;

/**
 * Draws what comes later once, where nobody sees it, while the student is still reading: the first time takes the graphics chip
 * and the script engine several frames, which would be the first ones after a tap. Only while nothing moves and no finger is
 * down: drawn during the first push it was itself the stutter.
 */
export function rehearse(world: World): void {
  const { act, ahead, aside, down, boxes, cam } = world;
  scheduleOnUI(() => {
    "worklet";
    let next = 1;
    let at = Number.NaN;
    let since = performance.now();
    const look = () => {
      const now = performance.now();
      const place = ahead.value + aside.value * 7 + cam.ty.value + cam.py.value + Math.min(3, boxes.value);
      if (place !== at || down.value > 0) {
        at = place;
        since = now;
        act.value = 0;
      } else if (now - since > QUIET) {
        act.value = next > ACTS ? 0 : next;
        next += 1;
        since = now - QUIET + ACT;
      }
      if (next <= ACTS + 1) requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
}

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
