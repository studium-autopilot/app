import type { SkCanvas } from "@shopify/react-native-skia";
import { planeMatrix, project, type Camera } from "./camera";
import type { NameList } from "./names";
import { DAY_DEPTH } from "./slabs";

/** What lies under the finger: a day of a week, or a programme's row. */
export interface Press {
  on: "day" | "row";
  /** The week, or the row's rank. */
  at: number;
  column: number;
}

export interface WorldView {
  width: number;
  height: number;
  cam: Camera;
  /** 0: the bare calendar, a day a key; 1: weeks as deep as their hours. */
  open: number;
  /** Seconds since the sessions began to rise. */
  boxes: number;
  /** 1 while the student stands in the landscape; 0 when the ground has become the page. */
  haze: number;
  /** How much taller this week's hours are in Heute than on the ground. */
  stretch: number;
  /** A road that only has its sessions left to show, on the one that has taken its place. */
  leaving: boolean;
  /** 1 once a road has sunk away under the one that takes its place. */
  sunk: number;
  /** 0: the ground is the calendar; 1: each of its rows is one wide key with a programme's name on it. */
  names: number;
  list: NameList | null;
  /** How far the list's rows are on their way from their last place to their next. */
  moved: number;
  press: Press | null;
  /** How deep the pressed key is held down. */
  down: number;
  /** How much is left of the words on the keys, while the chosen name flies over them. */
  hush: number;
  /** How blue the chosen row still is. */
  lit: number;
  /** The row that is chosen, by its rank. */
  chosen: number;
  /** Seconds a wave has been running over the keys, and how high it goes. */
  wave: number;
  swell: number;
  /** Where the haze ends under the title of the programmes. */
  under: number;
  /** How high the haze stands at the screen's foot over the programmes. */
  foot: number;
  /** How much deeper than its own hours a week still is, on its way from the road before it. */
  deep: number;
  /** Down to here the page's words stand, and how far the ground gives way to them (0 to 1). */
  lid: number;
  lidded: number;
  /** How much of the sky and of the town on the horizon is seen. */
  sky: number;
  /** How far the town has moved to the side, in points, as one looks round. */
  aside: number;
  /** How clearly the flags are seen, and when the first of them is set up. */
  flags: number;
  flagsAt: number;
  /** The one tile the camera is close to, by its middle on the ground, and how far those before it have made way (0 to 1). */
  spot: { x: number; y: number } | null;
  cleared: number;
  /** How far the other weeks are gone: in Heute's card stands this one alone. */
  alone: number;
}

/** Nearer than this before the camera nothing can be drawn. */
export const NEAREST = 0.7;

const DAY_GAP = 0.3;
const WEEK_GAP = 0.62;
export const DAY_HEIGHT = 0.17;
export const ROW_HEIGHT = 0.13;
export const BOX_HEIGHT = 0.17;
/** The wave: from one week to the next, how long a key is up, and how long until the next one sets off. */
const WAVE = { apart: 0.085, takes: 0.5, every: 1.15, high: 0.36 };

/** Where a week begins on the ground. */
export function weekStart(index: number, open: number, depth: number): number {
  "worklet";
  const pitch = (DAY_DEPTH + DAY_GAP) * (1 - open) + (depth + WEEK_GAP) * open;
  return index * pitch;
}

/** A thing set down: it shoots up, a little too far, and settles. */
export function risen(t: number): number {
  "worklet";
  if (t <= 0) return 0;
  if (t > 1.4) return 1;
  return 1 - Math.exp(-6.5 * t) * Math.cos(9.5 * t);
}

export const ramp = (value: number, from: number, to: number): number => {
  "worklet";
  const t = Math.max(0, Math.min(1, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** How high the wave lifts a week now; `late` is how much later than the week's first key this one is. */
export function waveAt(view: WorldView, index: number, late: number): number {
  "worklet";
  if (view.swell < 0.01) return 0;
  const since = view.wave - Math.max(-1, index) * WAVE.apart - late;
  if (since <= 0) return 0;
  const t = (since % WAVE.every) / WAVE.takes;
  if (t >= 1) return 0;
  const up = Math.sin(Math.PI * t);
  return up * up * WAVE.high * view.swell;
}

/**
 * A solid is its outline laid over itself, from the ground to its top: as many times as keep its side smooth at this size. A road to
 * the side is seen slanting, so there each layer also lies further out than the one under it. `x` is the road's left edge.
 */
export function layersOf(cam: Camera, x: number, y: number, lift: number): number {
  "worklet";
  // In the road's middle: the student's own one lies straight ahead, and more layers than it needs would cost it frames.
  const foot = project(cam, x + 2.5, y, 0);
  const top = project(cam, x + 2.5, y, lift);
  const tall = Math.hypot(top.x - foot.x, top.y - foot.y);
  // Close before the camera, and on an iPad, coarser steps would be seen as teeth along a slanting edge.
  return Math.max(1, Math.min(24, Math.ceil(tall / (tall > 16 ? 1.2 : 1.6))));
}

export function plane(canvas: SkCanvas, view: WorldView, z: number, x: number, y: number): void {
  "worklet";
  canvas.save();
  canvas.concat(planeMatrix(view.cam, z, x, y));
  if (view.stretch !== 1) canvas.scale(1, view.stretch);
}
