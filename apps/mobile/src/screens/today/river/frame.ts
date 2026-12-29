import type { IsoDate } from "@studium-autopilot/core";
import { shareOf, type River } from "./riverModel";

/** The measures of one picture. Every drawing takes its sizes in units of `s`. */
export interface Frame {
  width: number;
  height: number;
  /** One unit: 1 pt on a phone, more on an iPad. */
  s: number;
  /** Where the town and the trees stand: the quay's upper edge. */
  base: number;
  /** The water's surface at the far bank. */
  water: number;
  /** The line the boat floats on. */
  lane: number;
  /** The width of a week. */
  pitch: number;
  x(date: IsoDate): number;
}

/** From this width on the picture is an iPad's. */
export const WIDE = 600;

/** `low`: less sky and less water, where the week under it needs the height (an iPad in landscape). */
export function frameFor(width: number, river: River, low = false): Frame {
  const wide = width >= WIDE;
  const s = wide ? 1.42 : 1;
  const side = wide ? 26 : 17;
  const base = wide ? (low ? 150 : 176) : 150;
  const water = base + 7 * s;
  const inner = width - 2 * side;
  return {
    width,
    height: wide ? (low ? 232 : 268) : 230,
    s,
    base,
    water,
    lane: water + 26 * s,
    pitch: inner / Math.max(1, river.weeks.length),
    x: (date) => side + shareOf(river, date) * inner,
  };
}

/** The height of a bridge's deck over the quay, where its flags stand. */
export const deckOf = (frame: Frame): number => frame.base - 6 * frame.s;
