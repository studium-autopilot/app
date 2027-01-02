/** Where the things of Heute's picture stand, each in a measure of its own: the desk, the town, the Stiftskirche, the Österberg. */
import { WIDE, type Frame } from "../river/frame";
import type { SceneFrame } from "../scene/drawing";

/** The Österberg's width in its own measure; it ends with the picture. */
const HILL = 187;

export interface Places {
  desk: SceneFrame;
  /** Its houses stand from its left end to its width, where the way up the hill comes out from behind them. */
  town: SceneFrame;
  church: SceneFrame;
  hill: SceneFrame;
}

/** Narrower than this (an iPhone with enlarged display), the things get smaller with the card. */
const NARROW = 343;

/** From left to right, as the numbers under the picture: Lernen on the quay, ECTS in the town, the Gesamtnote on the hill. */
export function placesIn({ width, base }: Frame): Places {
  const at = (left: number, s: number, to = width): SceneFrame => ({ width: to, height: base, s, ground: base, left });
  const wide = width >= WIDE;
  // Never nothing: a page out of sight may be as wide as that, and every path is measured in it.
  const k = Math.min(1, Math.max(0.2, width / NARROW));
  const up = wide ? 0.98 : 0.66 * k;
  const hill = at(width - HILL * up, up);
  return {
    desk: wide ? at(width * 0.075, 0.95) : at(6, 0.72 * k),
    town: at(wide ? width * 0.075 + 165 : 98 * k, wide ? 1.3 : 1.02, hill.left + 2 * hill.s),
    church: at(width * (wide ? 0.4 : 0.365), wide ? 0.86 : 0.63 * k),
    hill,
  };
}
