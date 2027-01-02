import type { SkCanvas } from "@shopify/react-native-skia";
import type { Block, Face, WeekArt } from "./art";
import { depthOf, PER_UNIT } from "./camera";
import type { WorldPaints } from "./paints";
import { STANDS } from "./roadModel";
import { drawSide } from "./sides";
import { BOX_HEIGHT, DAY_HEIGHT, NEAREST, plane, ramp, risen, waveAt, type WorldView } from "./view";

/** How long a tile takes to turn over, and how high it is lifted for it. */
const TURN = 0.46;
const LIFTED = 0.42;
/** From how high a tile comes down. */
const DROP = 0.9;

/** One side of a tile on its plane, by day and by night. */
function drawFace(canvas: SkCanvas, face: Face, paints: WorldPaints, lit: number, near: boolean): void {
  "worklet";
  const { top, lit: night } = near && face.near ? face.near : face;
  canvas.drawPicture(top);
  if (!night || lit < 0.01) return;
  if (lit > 0.99) {
    canvas.drawPicture(night);
    return;
  }
  paints.sky.setAlphaf(lit);
  canvas.saveLayer(paints.sky);
  canvas.drawPicture(night);
  canvas.restore();
  paints.sky.setAlphaf(1);
}

/** A tile turning about its middle line, up from the ground and down again; half way it is edge on, and there it changes its face. */
function drawTurning(
  canvas: SkCanvas,
  block: Block,
  paints: WorldPaints,
  view: WorldView,
  at: { x: number; y: number; z: number; t: number; lit: number; near: boolean },
): void {
  "worklet";
  const { first, second } = block;
  const p = at.t * at.t * (3 - 2 * at.t);
  const face = p < 0.5 ? first : second;
  if (!face) return;
  const open = Math.max(0.02, Math.abs(Math.cos(Math.PI * p)));
  const to = second ?? first;
  const x = first.x + (to.x - first.x) * p;
  const y = first.y + (to.y - first.y) * p;
  plane(canvas, view, at.z + Math.sin(Math.PI * p) * LIFTED, at.x, at.y);
  canvas.translate(x, y);
  canvas.scale(1, open);
  canvas.translate(-face.x, -face.y);
  drawFace(canvas, face, paints, at.lit, at.near);
  canvas.restore();
}

/** Whether a tile lies between the camera and the one it is close to: it would fill the picture, and that one stands behind it. */
export function inTheWay(tile: { x: number; y: number }, spot: { x: number; y: number }): boolean {
  "worklet";
  return Math.abs(tile.x - spot.x) < 0.8 && tile.y < spot.y - 0.3;
}

export function drawBlocks(
  canvas: SkCanvas,
  week: WeekArt,
  paints: WorldPaints,
  view: WorldView,
  x: number,
  y: number,
  near: boolean,
): void {
  "worklet";
  const { cam, boxes } = view;
  const alive = 1 - view.sunk;
  if (alive < 0.02) return;
  const ground = DAY_HEIGHT * 0.3 * view.haze;
  const passing = depthOf(cam, y) < NEAREST;
  // What is half behind the camera has no outline on the screen: there the side is drawn as the tile laid over itself.
  const layers = passing ? 18 : 0;
  // On its way into Heute a block gives up its night light and takes Heute's own colour.
  const lit = ramp(view.haze, 0.05, 0.9);
  if (alive < 0.98) {
    paints.sky.setAlphaf(ramp(alive, 0, 0.6));
    canvas.saveLayer(paints.sky);
    paints.sky.setAlphaf(1);
  }
  for (const block of week.blocks) {
    const since = boxes - block.comes;
    if (since <= 0) continue;
    const base = ground + waveAt(view, week.index, block.x * 0.05) * view.haze;
    const lift = BOX_HEIGHT * view.haze * alive;
    const turned = (boxes - block.turns) / TURN;
    const { spot, cleared } = view;
    const stood = block.first ?? block.second;
    const yields =
      stood && spot && inTheWay({ x: x + stood.x / PER_UNIT, y: y - stood.y / PER_UNIT }, spot) ? cleared : 0;
    if (turned > 0 && turned < 1) {
      if (yields > 0.5) continue;
      drawTurning(canvas, block, paints, view, { x, y, z: base + lift, t: turned, lit, near });
      continue;
    }
    const face = turned >= 1 ? block.second : block.first;
    if (!face) continue;
    const down = block.comes === STANDS ? 1 : risen(since);
    // What we fly over gives way before its near edge is behind us.
    const passed = passing ? ramp(depthOf(cam, y - (face.y + face.half) / PER_UNIT), 0.12, 0.42) : 1;
    const before = Math.min(passed, 1 - yields);
    if (before < 0.02) continue;
    const small = block.comes === STANDS ? before : Math.min(before, since / 0.16);
    const over = base + (1 - down) * DROP * view.haze;
    const grown = small < 1 ? { x: face.x, y: face.y, by: small } : undefined;
    if (!passing && lift > 0.001)
      for (const { outline, paint } of face.solid)
        drawSide(canvas, paints.pen, paint, view, { outline, x, y, from: over, to: over + lift, grown });
    for (let layer = 0; layer < layers; layer++) {
      plane(canvas, view, over + (lift * layer) / layers, x, y);
      if (small < 1) {
        canvas.translate(face.x, face.y);
        canvas.scale(small, small);
        canvas.translate(-face.x, -face.y);
      }
      canvas.drawPicture(face.side);
      canvas.restore();
    }
    plane(canvas, view, over + lift, x, y);
    if (small < 1) {
      canvas.translate(face.x, face.y);
      canvas.scale(small, small);
      canvas.translate(-face.x, -face.y);
    }
    drawFace(canvas, face, paints, lit, near);
    canvas.restore();
  }
  if (alive < 0.98) canvas.restore();
}
