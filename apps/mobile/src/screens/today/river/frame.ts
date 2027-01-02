import type { IsoDate } from "@studium-autopilot/core";
import { shareOf, type River } from "./riverModel";

/** The measures of Heute's picture. Every drawing takes its sizes in units of `s`. */
export interface Frame {
  width: number;
  height: number;
  /** One unit: 1 pt on a phone, more on an iPad. */
  s: number;
  /** How far down the words in the sky reach. */
  words: number;
  /** Where the town stands: the quay's upper edge. */
  base: number;
  /** The water's surface at the far bank. */
  water: number;
  /** The line the boat floats on. */
  lane: number;
  x(date: IsoDate): number;
}

/** From this width on the picture is an iPad's. */
export const WIDE = 600;

/** The land's height under the words, the castle's towers included, and the river's. */
const LAND = 90;
const WATER = 50;

/** The share of the sky, from its top, that the words reach down: it has one colour there, so they read on all of it. */
export const clearSky = ({ words, water }: Pick<Frame, "words" | "water">) => words / water;

/** A longer greeting or larger text makes the sky taller; the land under it stays as it is. */
export function frameFor(width: number, river: Pick<River, "start" | "days">, words: number): Frame {
  const s = width >= WIDE ? 1.2 : 1;
  const side = 17 * s;
  const base = Math.round(words) + LAND;
  const water = base + 6.5 * s;
  const inner = width - 2 * side;
  return {
    width,
    height: Math.round(water + WATER),
    s,
    words,
    base,
    water,
    lane: water + 21 * s,
    x: (date) => side + shareOf(river, date) * inner,
  };
}
