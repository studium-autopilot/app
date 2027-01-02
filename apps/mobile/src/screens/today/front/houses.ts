/** The houses on the Neckarfront from the Hölderlinturm to the bridge, in the order they stand there. */
import { FRONT } from "../../../ui/tokens";

export interface House {
  /** Its width and its eaves' height. */
  w: number;
  h: number;
  /** The gable over the eaves; of a house that turns its long side to the river, the roof. */
  top: number;
  wall: string;
  shutters: string;
  roof: string;
  /** Windows side by side on a floor. */
  columns: number;
  /** Turns its long side to the river. */
  long?: boolean;
  /** Timber frames under the plaster's edge. */
  timber?: boolean;
  /** One of the few a phone has room for. */
  core?: boolean;
  /** A garden before it: it stands a little back from its neighbour. */
  gap?: number;
}

const { walls: W, shutters: S, roofs: R } = FRONT;

/** Between the tower and the church. */
const WEST: readonly House[] = [
  { w: 15, h: 23, top: 10.5, wall: W.paleGreen, shutters: S.green, roof: R.dark, columns: 3, core: true },
  { w: 13.5, h: 26, top: 9.5, wall: W.grey, shutters: S.brown, roof: R.brown, columns: 3 },
  { w: 15, h: 25, top: 6.5, wall: W.white, shutters: S.red, roof: R.red, columns: 4, long: true, gap: 0.6, core: true },
  { w: 11, h: 18, top: 8.6, wall: W.grey, shutters: S.slate, roof: R.brown, columns: 2 },
  { w: 13.5, h: 25, top: 9, wall: W.cream, shutters: S.forest, roof: R.dark, columns: 3 },
  { w: 13, h: 27.5, top: 9, wall: W.orange, shutters: S.forest, roof: R.red, columns: 3, core: true },
  { w: 18.5, h: 28.5, top: 12.5, wall: W.brown, shutters: S.brown, roof: R.brown, columns: 5, gap: 0.8 },
  { w: 14, h: 30, top: 10.5, wall: W.white, shutters: S.leaf, roof: R.brown, columns: 3, core: true },
  { w: 12, h: 33.5, top: 9, wall: W.white, shutters: S.red, roof: R.red, columns: 3 },
  { w: 9.5, h: 23.5, top: 8, wall: W.pink, shutters: S.blue, roof: R.red, columns: 2, core: true },
  { w: 14, h: 31, top: 11, wall: W.yellow, shutters: S.red, roof: R.red, columns: 3, core: true },
];
/** Below the church: low ones, so that it stands free as far as it is built. */
const BELOW: readonly House[] = [
  { w: 17, h: 8, top: 4.8, wall: W.cream, shutters: S.forest, roof: R.red, columns: 4, long: true },
  { w: 13, h: 7, top: 4.4, wall: W.pink, shutters: S.slate, roof: R.brown, columns: 3, long: true, gap: 1.2 },
  { w: 19, h: 8.4, top: 4.8, wall: W.white, shutters: S.red, roof: R.red, columns: 5, long: true },
  { w: 14, h: 7.2, top: 4.4, wall: W.orange, shutters: S.forest, roof: R.brown, columns: 3, long: true, gap: 1.6 },
  { w: 17, h: 8, top: 4.8, wall: W.grey, shutters: S.green, roof: R.red, columns: 4, long: true },
];
/** From the church to the bridge. */
const EAST: readonly House[] = [
  { w: 12.5, h: 32, top: 11, wall: W.mint, shutters: S.teal, roof: R.brown, columns: 3, core: true },
  { w: 14, h: 28, top: 11.5, wall: W.white, shutters: S.brown, roof: R.dark, columns: 3, timber: true, core: true },
  { w: 16, h: 24, top: 7, wall: W.pink, shutters: S.red, roof: R.red, columns: 4, long: true, gap: 0.8, core: true },
  { w: 12.5, h: 27, top: 9.5, wall: W.cream, shutters: S.leaf, roof: R.brown, columns: 3 },
  { w: 12.5, h: 25, top: 9.5, wall: W.orange, shutters: S.forest, roof: R.brown, columns: 3 },
  { w: 14.5, h: 27, top: 10, wall: W.paleGreen, shutters: S.red, roof: R.dark, columns: 3 },
  { w: 12, h: 24, top: 9, wall: W.yellow, shutters: S.forest, roof: R.brown, columns: 3 },
  { w: 13, h: 21, top: 10, wall: W.white, shutters: S.blue, roof: R.red, columns: 3, timber: true },
  { w: 13, h: 18, top: 6, wall: W.pink, shutters: S.slate, roof: R.brown, columns: 3, long: true, gap: 0.8 },
];

/** The Hölderlinturm with the house it grew from, in units from its left end. */
export const TOWER_WIDTH = 30;

export interface Placed extends House {
  x: number;
  /** Its place in the row, which decides on its chimney and its door. */
  i: number;
}

/** As many of `houses` as fit from `from` to `to`, on a wide window over again; each gives or takes a little of its width until they fill it. */
function fill(houses: readonly House[], from: number, to: number): readonly Omit<Placed, "i">[] {
  const wide = (own: readonly House[]) => own.reduce((sum, { w, gap = 0 }) => sum + w + gap + 0.25, 0);
  const row: House[] = [];
  for (let i = 0; ; i++) {
    // There and back again: the same neighbours never follow one another.
    const k = i % Math.max(1, 2 * houses.length - 2);
    const house = houses[k < houses.length ? k : 2 * houses.length - 2 - k];
    if (!house) break;
    // A last one may squeeze in where most of it fits.
    if (wide([...row, house]) * 0.93 > to - from) break;
    row.push(house);
  }
  const k = Math.min(1.12, (to - from) / Math.max(1, wide(row)));
  let x = from;
  return row.map((house) => {
    const start = x + (house.gap ?? 0) * k;
    x = start + (house.w + 0.25) * k;
    return { ...house, w: house.w * k, x: start };
  });
}

/** The row from the tower to `units`, low where the church stands over it. */
export function rowTo(units: number, church: readonly [from: number, to: number]): readonly Placed[] {
  const few = church[0] - TOWER_WIDTH < 120;
  const of = (houses: readonly House[]) => (few ? houses.filter(({ core }) => core) : houses);
  return [
    ...fill(of(WEST), TOWER_WIDTH + 0.6, church[0]),
    ...fill(BELOW, church[0] + 0.6, church[1]),
    ...fill(of(EAST), church[1] + 0.4, units),
  ].map((house, i) => ({ ...house, i }));
}
