/** Where the things of Heute's picture stand, each in a measure of its own: the castle, the Neckarfront, the Stiftskirche, the Österberg. */
import { WIDE, type Frame } from "../river/frame";
import type { SceneFrame } from "../scene/drawing";

/** The Österberg's width in its own measure; it ends with the picture. */
const HILL = 187;

export interface Places {
  /** The castle on its hill, over the roofs. */
  castle: SceneFrame;
  /** The Neckarfront, from the Hölderlinturm on. */
  front: SceneFrame;
  church: SceneFrame;
  /** The quay before the last houses, where the blocks for the church are landed. */
  yard: SceneFrame;
  hill: SceneFrame;
}

/** Narrower than this (an iPhone with enlarged display), the things get smaller with the card. */
const NARROW = 343;

/** From left to right, as the numbers under the picture: Lernen in its boat before the castle, ECTS in the town, the Gesamtnote on the hill. */
export function placesIn({ width, base }: Pick<Frame, "width" | "base">): Places {
  const at = (left: number, s: number, lift = 0): SceneFrame => ({ width, height: base, s, ground: base - lift, left });
  const wide = width >= WIDE;
  // Never nothing: a page out of sight may be as wide as that, and every path is measured in it.
  const k = Math.min(1, Math.max(0.2, width / NARROW));
  const up = wide ? 0.98 : 0.66 * k;
  const hill = at(width - HILL * up, up);
  const church = wide ? at(width * 0.425, 0.8, 18) : at(width * 0.405, 0.58 * k, 13 * k);
  return {
    castle: wide ? at(width * 0.055, 1.1, 48) : at(8 * k, 0.86 * k, 45),
    front: {
      ...at(wide ? width * 0.095 : 36 * k, wide ? 1.3 : 0.94 * k),
      width: hill.left + (wide ? 22 : 30) * hill.s,
    },
    church,
    yard: at(hill.left - (wide ? 108 : 76 * k), wide ? 0.86 : 0.62 * k),
    hill,
  };
}

/** The willows before the front, in its measure: beside the tower, and on a wide picture one among the houses. */
export const placesOfWillows = (wide: boolean): readonly (readonly [x: number, tall: number, half: number])[] =>
  wide
    ? [
        [-15, 26, 10.5],
        [73, 22, 9.5],
      ]
    : [[-12, 25, 9]];

/** Where the spire begins, from the left: on a wide picture it stands as high as the line under the greeting. */
export function spireAt(width: number): number {
  const { church } = placesIn({ width, base: 0 });
  return church.left + 121 * church.s;
}
