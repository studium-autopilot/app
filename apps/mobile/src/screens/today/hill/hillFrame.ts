/** The measure of the Österberg's picture. */
import type { SceneFrame } from "../scene/drawing";

/** The hill's width, anchored at the right, and its height with the sky over the tower. */
const SPAN = 187;
const RISE = 152;
const LARGEST = 1.2;

/** `chisel` draws in it: `h` counts from the picture's lower edge. */
export function hillFrame(width: number, height: number): SceneFrame {
  const s = Math.max(0.2, Math.min(height / RISE, width / SPAN, LARGEST));
  return { width, height, s, ground: height, left: width - SPAN * s };
}
