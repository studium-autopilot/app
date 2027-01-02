import type { SkCanvas, SkPaint, SkPathBuilder } from "@shopify/react-native-skia";
import { PER_UNIT, project } from "./camera";
import type { WorldView } from "./view";

/** How a corner's round is walked: this many steps from one edge to the next. */
const STEPS = 3;

/** The outline of a tile or a key on its week's page, in hundredths of a unit: `[x, y, x, y, …]`, convex. */
export type Outline = readonly number[];

export interface Side {
  outline: Outline;
  /** The week's origin on the ground, and between which heights the solid stands. */
  x: number;
  y: number;
  from: number;
  to: number;
  /** A tile that is still growing: about which point of its page, and how large it is by now. */
  grown?: { x: number; y: number; by: number } | undefined;
}

export interface Corners {
  x: number;
  y: number;
  width: number;
  height: number;
  /** How round its left and its right corners are. */
  left: number;
  right: number;
}

export function outlineOf({ x, y, width, height, left, right }: Corners): Outline {
  "worklet";
  const points: number[] = [];
  const turn = (cx: number, cy: number, r: number, from: number) => {
    const steps = r < 0.5 ? 0 : STEPS;
    for (let i = 0; i <= steps; i++) {
      const at = ((from + (steps ? i / steps : 0)) * Math.PI) / 2;
      points.push(cx + Math.cos(at) * r, cy + Math.sin(at) * r);
    }
  };
  turn(x + width - right, y + height - right, right, 0);
  turn(x + left, y + height - left, left, 1);
  turn(x + left, y + left, left, 2);
  turn(x + width - right, y + right, right, 3);
  return points;
}

/** The smallest convex outline around points, by Andrew's monotone chain: indices would cost a phone more than the numbers themselves. */
export function hullOf(points: readonly { x: number; y: number }[]): { x: number; y: number }[] {
  "worklet";
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const half = (from: readonly { x: number; y: number }[]) => {
    const chain: { x: number; y: number }[] = [];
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
 * The side of a solid that stands between two heights, as the eye sees it: everything its outline passes over on its way up. One
 * shape on the screen instead of the outline drawn over itself a dozen times, and without teeth however slanting it is seen.
 */
export function drawSide(canvas: SkCanvas, pen: SkPathBuilder, paint: SkPaint, view: WorldView, side: Side): void {
  "worklet";
  const { outline, x: ox, y: oy, from, to, grown } = side;
  const points: { x: number; y: number }[] = [];
  for (let i = 0; i < outline.length; i += 2) {
    let px = outline[i] ?? 0;
    let py = outline[i + 1] ?? 0;
    if (grown) {
      px = grown.x + (px - grown.x) * grown.by;
      py = grown.y + (py - grown.y) * grown.by;
    }
    const x = ox + px / PER_UNIT;
    const y = oy - (py * view.stretch) / PER_UNIT;
    points.push(project(view.cam, x, y, from), project(view.cam, x, y, to));
  }
  pen.addPoly(hullOf(points), true);
  const shape = pen.detach();
  canvas.drawPath(shape, paint);
  // One a tile and frame: left to the engine they would pile up, for it sees only their small handles.
  shape.dispose();
}
