/** Where the river's flags stand, and how high each flies. */
import { addDays, type IsoDate } from "@studium-autopilot/core";
import { deckOf, type Frame } from "./frame";
import type { River, RiverDate } from "./riverModel";

export type RiverFlag = RiverDate & {
  /** The next date of all: taller, and its cloth moves. */
  next: boolean;
  x: number;
  y: number;
  k: number;
  /** The pole's height as a share of a full one. */
  rise: number;
  /** In the water, not on a bridge. */
  afloat: boolean;
};

/** A flag's size, and how wide its cloth is at that size (`clothPath`). */
export const flagScale = (s: number, next: boolean): number => s * (next ? 1.25 : 0.84);
const clothWidth = (k: number): number => 11 * k;

/** The low pole's share: its cloth hangs just under a full pole's. */
const LOW = 0.56;

/**
 * Dates a few days apart stand closer than a cloth is wide: every flag whose cloth would lie on the one before it flies low, so
 * each keeps its day and shows its shape. With both heights taken it goes where more of it is seen.
 */
export function rises(places: readonly { x: number; cloth: number }[]): readonly number[] {
  let high = -Infinity;
  let low = -Infinity;
  return places.map(({ x, cloth }) => {
    if (x >= high || high <= low) {
      high = x + cloth;
      return 1;
    }
    low = x + cloth;
    return LOW;
  });
}

/** The flags from `from` on: the Monday of the week the boat is in, whose dates it has just reached. */
export function flagsOf(river: River, frame: Frame, from: IsoDate): readonly RiverFlag[] {
  const { s, lane } = frame;
  const end = addDays(river.start, river.days);
  const flags = river.ahead
    .filter((entry) => entry.date >= from && entry.date < end)
    .map((entry) => {
      const next = entry.id === river.ahead[0]?.id;
      const bridged =
        entry.kind === "exam" &&
        river.bridges.some(
          (bridge) =>
            entry.date >= bridge.start &&
            entry.date <= bridge.end &&
            frame.x(bridge.end) - frame.x(bridge.start) > 12 * s,
        );
      return {
        ...entry,
        next,
        x: frame.x(entry.date) + 2 * s,
        y: bridged ? deckOf(frame) : lane - 3 * s,
        k: flagScale(s, next),
        rise: 1,
        afloat: !bridged,
      };
    });
  // The next date's flag stands over the others, and a bridge's over the water's: each group makes room for its own.
  for (const afloat of [true, false]) {
    const group = flags.filter((flag) => !flag.next && flag.afloat === afloat);
    rises(group.map((flag) => ({ x: flag.x, cloth: clothWidth(flag.k) }))).forEach((rise, i) => {
      const flag = group[i];
      if (flag) flag.rise = rise;
    });
  }
  return flags;
}
