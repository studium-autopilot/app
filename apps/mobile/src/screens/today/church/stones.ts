import { steady } from "../scene/pen";

/** The Stiftskirche in 180 stones, one per ECTS, in the order they are laid: the choir, the nave, then the tower. */

export type Part = "choir" | "nave" | "tower" | "belfry" | "spire";

/** A stone in the church's own measure: `x` from its left end, `h` over the ground. */
export interface Stone {
  part: Part;
  x: number;
  h: number;
  w: number;
  tall: number;
}

/** Where each part stands: its ends, its foot and its wall's top. */
export const PARTS: Record<Part, { from: number; to: number; foot: number; top: number }> = {
  choir: { from: 8, to: 46, foot: 0, top: 32 },
  nave: { from: 46, to: 120, foot: 0, top: 32 },
  tower: { from: 120, to: 148, foot: 0, top: 72 },
  belfry: { from: 123, to: 145, foot: 72, top: 82 },
  spire: { from: 122, to: 146, foot: 82, top: 119 },
};

/** A part's courses; `row` says how many stones a course has. Courses are shifted, so no joint stands on another. */
function courses(part: Part, count: number, row: (course: number) => number): Stone[] {
  const { from, to, foot, top } = PARTS[part];
  const tall = (top - foot) / count;
  return Array.from({ length: count }, (_, course) => {
    const stones = row(course);
    const w = (to - from) / stones;
    const shift = course % 2 && row(0) === row(1) ? w / 2 : 0;
    return Array.from({ length: stones }, (_unused, i): Stone => {
      const left = i === 0 ? from : from + i * w + shift;
      const right = i === stones - 1 ? to : from + (i + 1) * w + shift;
      return { part, x: left, h: foot + course * tall, w: right - left, tall };
    });
  }).flat();
}

export const STONES: readonly Stone[] = [
  ...courses("choir", 8, () => 5),
  ...courses("nave", 8, () => 9),
  ...courses("tower", 18, (course) => 3 + (course % 2)),
  ...courses("belfry", 2, () => 2),
  ...courses("spire", 1, () => 1),
];

/** Which of the three sandstones it is hewn from. */
export const toneOf = (stone: Stone): 0 | 1 | 2 =>
  (Math.floor(steady(Math.round(stone.x * 7 + stone.h * 13), 5) * 5) % 3) as 0 | 1 | 2;

/** How many stones lie: the share of the degree, a first one from the first credit on and the last only once it is complete. */
export function laidStones(earned: number, total: number, complete: boolean): number {
  if (complete) return STONES.length;
  if (earned <= 0 || total <= 0) return 0;
  return Math.max(1, Math.min(STONES.length - 1, Math.floor((earned / total) * STONES.length + 1e-6)));
}

/** How high a part's wall stands over its whole length. */
export function wallOf(part: Part, laid: number): number {
  const open = STONES.findIndex((stone, i) => stone.part === part && i >= laid);
  return open === -1 ? PARTS[part].top : (STONES[open]?.h ?? PARTS[part].foot);
}

export const isBuilt = (part: Part, laid: number): boolean => wallOf(part, laid) === PARTS[part].top;

/** It rises over the nave: the crane rides on it. */
export const isTall = (part: Part): boolean => PARTS[part].top > PARTS.nave.top;
