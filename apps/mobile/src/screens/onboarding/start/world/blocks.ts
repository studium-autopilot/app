import type { SkCanvas } from "@shopify/react-native-skia";
import type { Block, Face, Skin, WeekArt } from "./art";
import { depthOf, PER_UNIT } from "./camera";
import type { WorldPaints } from "./paints";
import { STANDS } from "./roadModel";
import { drawSide, drawTop, farAt, FARTHEST, type Far, type Lies } from "./sides";
import { BOX_HEIGHT, DAY_HEIGHT, NEAREST, plane, ramp, risen, waveAt, type WorldView } from "./view";

/** How long a tile takes to turn over, and how high it is lifted for it. */
const TURN = 0.46;
const LIFTED = 0.42;
/** From how high a tile comes down. */
const DROP = 0.9;

/** One skin of a tile as it lies. */
function drawSkin(
  canvas: SkCanvas,
  skin: Skin,
  paints: WorldPaints,
  view: WorldView,
  lies: Lies,
  far: Far,
  near: boolean,
): void {
  "worklet";
  for (const { shape, paint } of far === FARTHEST ? skin.plain : skin.plates)
    drawTop(canvas, paints.pen, paint, view, shape[far], lies);
  const words = skin.words ?? (near ? skin.near : null);
  if (!words) return;
  const { bent } = lies;
  plane(canvas, view, lies.z, lies.x, lies.y);
  if (bent) {
    canvas.translate(bent.to.x, bent.to.y);
    canvas.scale(bent.wide, bent.tall);
    canvas.translate(-bent.from.x, -bent.from.y);
  }
  canvas.drawPicture(words);
  canvas.restore();
}

/** One side of a tile, by day and by night. */
function drawFace(
  canvas: SkCanvas,
  face: Face,
  paints: WorldPaints,
  view: WorldView,
  lies: Lies,
  { lit, near, far }: { lit: number; near: boolean; far: Far },
): void {
  "worklet";
  const night = lit < 0.01 ? null : face.night;
  if (!night || lit <= 0.99) drawSkin(canvas, face.day, paints, view, lies, far, near);
  if (!night) return;
  if (lit > 0.99) return drawSkin(canvas, night, paints, view, lies, far, near);
  paints.sky.setAlphaf(lit);
  canvas.saveLayer(paints.sky);
  paints.sky.setAlphaf(1);
  drawSkin(canvas, night, paints, view, lies, far, near);
  canvas.restore();
}

/** A tile turning about its middle line, up from the ground and down again; half way it is edge on, and there it changes its face. */
function drawTurning(
  canvas: SkCanvas,
  block: Block,
  paints: WorldPaints,
  view: WorldView,
  { x, y, z }: Lies,
  { t, ...how }: { t: number; lit: number; near: boolean; far: Far },
): void {
  "worklet";
  const { first, second } = block;
  const p = t * t * (3 - 2 * t);
  const face = p < 0.5 ? first : second;
  if (!face) return;
  const end = second ?? first;
  const to = { x: first.x + (end.x - first.x) * p, y: first.y + (end.y - first.y) * p };
  const bent = { from: face, to, wide: 1, tall: Math.max(0.02, Math.abs(Math.cos(Math.PI * p))) };
  drawFace(canvas, face, paints, view, { x, y, z: z + Math.sin(Math.PI * p) * LIFTED, bent }, how);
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
  const far = farAt(cam, y);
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
      drawTurning(canvas, block, paints, view, { x, y, z: base + lift }, { t: turned, lit, near, far });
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
    const bent = small < 1 ? { from: face, to: face, wide: small, tall: small } : undefined;
    const top = over + lift;
    if (lift > 0.001)
      for (const { shape, paint } of face.sides)
        drawSide(canvas, paints.pen, paint, view, shape[far], { x, y, z: over, bent }, top);
    drawFace(canvas, face, paints, view, { x, y, z: top, bent }, { lit, near, far });
  }
  if (alive < 0.98) canvas.restore();
}
