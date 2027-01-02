/** What a frame may take at most, in ms: 30 in a second, which is what the slowest phone has of it. */
export const SMOOTH = 34;
/** Rounds through the pictures that count, after the first: that one makes the graphics chip's programs. */
const ROUNDS = 3;

export interface Pace {
  /** Pixels a point. */
  density: number;
  /** What a frame takes then, in ms. */
  took: number;
}

/**
 * How finely this computer draws the coming pictures without stuttering: as finely as its screen shows them, or half as finely, and
 * how long a frame takes then.
 */
export function paceOf<T>(coming: readonly T[], density: number, draw: (picture: T, density: number) => number): Pace {
  const at = (fine: number): Pace => {
    for (const one of coming) draw(one, fine);
    const took = Array.from({ length: ROUNDS }, () => coming.map((one) => draw(one, fine))).flat();
    took.sort((a, b) => a - b);
    return { density: fine, took: took[took.length >> 1] ?? 0 };
  };
  const sharp = at(density);
  if (sharp.took <= SMOOTH || density <= 1) return sharp;
  const coarse = at(Math.max(1, density / 2));
  return coarse.took < sharp.took ? coarse : sharp;
}
