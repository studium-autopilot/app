import type { SkCanvas, SkPaint, SkPathBuilder } from "@shopify/react-native-skia";
import { depthOf, PER_UNIT, type Camera } from "./camera";
import type { WorldView } from "./view";

/**
 * The flat shapes of the ground, set on the screen as they are seen: the tops of tiles and keys and the sides under them. Handed to
 * Skia lying in perspective each of them was painted by the processor and sent to the graphics chip as a picture, which took most
 * of a frame; as shapes of the screen the chip draws them all by itself. Only words lie in perspective still.
 */

/** A shape on its week's page, in hundredths of a unit: `[x, y, x, y, …]`, convex. */
export type Outline = readonly number[];

/** How far off something lies: from 0, right before the camera, to `FARTHEST`. */
export type Far = 0 | 1 | 2 | 3;
export const FARTHEST = 3;
/** The same shape for each distance: the smaller it is seen, the fewer points its round corners need. */
export type Shape = readonly [Outline, Outline, Outline, Outline];

/** How a corner's round is walked: this many steps from one edge to the next. Nowhere is it half a point off. */
const STEPS = [6, 3, 2, 0] as const;
/** From which size on, in points a unit. */
const SEEN = [110, 45, 18] as const;

export interface Corners {
  x: number;
  y: number;
  width: number;
  height: number;
  /** How round its left and its right corners are. */
  left: number;
  right: number;
}

export function outlineOf({ x, y, width, height, left, right }: Corners, far: Far = 0): Outline {
  "worklet";
  const points: number[] = [];
  const turn = (cx: number, cy: number, r: number, from: number) => {
    const steps = r < 0.5 ? 0 : STEPS[far];
    for (let i = 0; i <= steps; i++) {
      const at = ((from + (steps ? i / steps : 0)) * Math.PI) / 2;
      // Without a round the corner itself.
      if (steps) points.push(cx + Math.cos(at) * r, cy + Math.sin(at) * r);
      else points.push(cx + (from === 0 || from === 3 ? r : -r), cy + (from < 2 ? r : -r));
    }
  };
  turn(x + width - right, y + height - right, right, 0);
  turn(x + left, y + height - left, left, 1);
  turn(x + left, y + left, left, 2);
  turn(x + width - right, y + right, right, 3);
  return points;
}

export const shapeOf = (corners: Corners): Shape => [
  outlineOf(corners, 0),
  outlineOf(corners, 1),
  outlineOf(corners, 2),
  outlineOf(corners, 3),
];

/** Which of a shape's outlines does for what lies at `y` on the ground. */
export function farAt(cam: Camera, y: number): Far {
  "worklet";
  const scale = cam.focal / Math.max(0.05, depthOf(cam, y));
  return scale > SEEN[0] ? 0 : scale > SEEN[1] ? 1 : scale > SEEN[2] ? 2 : FARTHEST;
}

/** A tile that is growing or turning over: the point `from` of its page lies at `to`, and round it everything is `wide` and `tall` times as large. */
export interface Bent {
  from: { x: number; y: number };
  to: { x: number; y: number };
  wide: number;
  tall: number;
}

/** Where a shape lies: its week's origin on the ground and the height over it. */
export interface Lies {
  x: number;
  y: number;
  z: number;
  bent?: Bent | undefined;
}

interface Point {
  x: number;
  y: number;
}

/** An outline on the screen; `project` for many points, with what is the same for all of them worked out once. */
function seen(outline: Outline, view: WorldView, { x: ox, y: oy, z, bent }: Lies, out: Point[]): Point[] {
  "worklet";
  const { tx, ty, px: cx, py: cy, dist, focal, pitch } = view.cam;
  const c = Math.cos((pitch * Math.PI) / 180);
  const s = Math.sin((pitch * Math.PI) / 180);
  for (let i = 0; i < outline.length; i += 2) {
    let px = outline[i] ?? 0;
    let py = outline[i + 1] ?? 0;
    if (bent) {
      px = bent.to.x + (px - bent.from.x) * bent.wide;
      py = bent.to.y + (py - bent.from.y) * bent.tall;
    }
    const y = oy - (py * view.stretch) / PER_UNIT - ty;
    const by = focal / Math.max(0.05, y * c - z * s + dist);
    out.push({ x: cx + (ox + px / PER_UNIT - tx) * by, y: cy - (y * s + z * c) * by });
  }
  return out;
}

function fill(canvas: SkCanvas, pen: SkPathBuilder, paint: SkPaint, points: Point[]): void {
  "worklet";
  pen.addPoly(points, true);
  const shape = pen.detach();
  canvas.drawPath(shape, paint);
  // Hundreds a frame: left to the engine they would pile up, for it sees only their small handles.
  shape.dispose();
}

/** A top. */
export function drawTop(
  canvas: SkCanvas,
  pen: SkPathBuilder,
  paint: SkPaint,
  view: WorldView,
  outline: Outline,
  lies: Lies,
): void {
  "worklet";
  fill(canvas, pen, paint, seen(outline, view, lies, []));
}

/** The smallest convex outline around points, by Andrew's monotone chain: indices would cost a phone more than the numbers themselves. */
export function hullOf(points: readonly Point[]): Point[] {
  "worklet";
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const half = (from: readonly Point[]) => {
    const chain: Point[] = [];
    for (const p of from) {
      for (;;) {
        const b = chain[chain.length - 1];
        const a = chain[chain.length - 2];
        if (!a || !b || (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) > 0) break;
        chain.pop();
      }
      chain.push(p);
    }
    chain.pop();
    return chain;
  };
  return [...half(sorted), ...half(sorted.reverse())];
}

/**
 * The side of a solid that stands between `lies.z` and `to`, as the eye sees it: everything its outline passes over on its way up.
 * One shape instead of the outline drawn over itself a dozen times, and without teeth however slanting it is seen.
 */
export function drawSide(
  canvas: SkCanvas,
  pen: SkPathBuilder,
  paint: SkPaint,
  view: WorldView,
  outline: Outline,
  lies: Lies,
  to: number,
): void {
  "worklet";
  const points = seen(outline, view, lies, []);
  fill(canvas, pen, paint, hullOf(seen(outline, view, { ...lies, z: to }, points)));
}
