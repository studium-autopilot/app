/** The way up the Österberg as a scale: every grade has its place from left to right, the last that passes at the foot, the best at the tower. */
import { bestGrade, passLimit, type GradeScale } from "@studium-autopilot/core";

/** Where the scale begins and ends, in the picture's measure. */
const FOOT = 20;
const TOP = 150;

/** Where the student waits for their first grade. */
export const GATE = 7;

/** The path's height over the picture's lower edge along its way. */
const RISE: readonly (readonly [x: number, h: number])[] = [
  [FOOT, 23],
  [42, 26],
  [63, 32],
  [85, 42],
  [107, 55],
  [129, 68],
  [TOP, 78],
  [190, 84],
];

/** The path's middle at `x`, smooth between its places; level before the scale begins. */
export function heightAt(x: number): number {
  if (x <= FOOT) return 23 - (FOOT - x) * 0.06;
  const i = Math.min(
    RISE.length - 2,
    Math.max(
      0,
      RISE.findLastIndex(([place]) => place <= x),
    ),
  );
  const point = (k: number) => RISE[Math.min(RISE.length - 1, Math.max(0, k))] ?? [0, 0];
  const [a, b, c, d] = [point(i - 1), point(i), point(i + 1), point(i + 2)];
  const t = Math.min(1, (x - b[0]) / (c[0] - b[0]));
  const lean = (from: readonly [number, number], to: readonly [number, number]) =>
    to[0] === from[0] ? 0 : ((to[1] - from[1]) / (to[0] - from[0])) * (c[0] - b[0]);
  const [m, k] = [lean(a, c), lean(b, d)];
  return (
    (2 * t ** 3 - 3 * t ** 2 + 1) * b[1] +
    (t ** 3 - 2 * t ** 2 + t) * m +
    (3 * t ** 2 - 2 * t ** 3) * c[1] +
    (t ** 3 - t ** 2) * k
  );
}

/** Where a grade stands from left to right, on either scale. */
export function placeOf(grade: number, scale: GradeScale): number {
  const [best, limit] = [bestGrade(scale), passLimit(scale)];
  return FOOT + Math.min(1, Math.max(0, (grade - limit) / (best - limit))) * (TOP - FOOT);
}

/** The path's band between two places. */
export function trailBand(from: number, to: number, deep: number): readonly (readonly [x: number, h: number])[] {
  const steps = Math.max(2, Math.ceil((to - from) / 4));
  const places = Array.from({ length: steps + 1 }, (_, i) => from + ((to - from) * i) / steps);
  return [
    ...places.map((x) => [x, heightAt(x) + deep / 2] as const),
    ...places.map((x) => [x, heightAt(x) - deep / 2] as const).reverse(),
  ];
}
