/** The measure of the Stiftskirche's picture, and what it shows. */
import type { SceneFrame } from "../scene/drawing";

/** The church's width with the yard beside it, and its height with the ground and the sky over the vane. */
const SPAN = 187;
const RISE = 138;
/** Larger, the choir's cross would reach the words on an upright iPad. */
const LARGEST = 1.15;

export function churchFrame(width: number, height: number): SceneFrame {
  // A page out of sight measures nothing, and the backdrop fills the width with houses of this size.
  const s = Math.max(0.2, Math.min(height / RISE, width / SPAN, LARGEST));
  return { width, height, s, ground: height - 13 * s, left: width - SPAN * s };
}

export interface ChurchFacts {
  /** Stones laid (`laidStones`). */
  laid: number;
  /** The modules the student takes this semester: that many hewn blocks wait beside the church. */
  waiting: number;
  /** Minutes after midnight, for the clock. */
  minute: number;
}
