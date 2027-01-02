/**
 * The first start's one camera over the ground. A unit is a day's column; x runs from Monday (0) to the weekend (5), y ahead in time,
 * z up. The camera looks at one point of the ground (`tx`, `ty`), which stands at `px`, `py` on the screen, `dist` away. At a pitch of
 * 90° it looks straight down and the ground is drawn to scale, `focal / dist` points a unit: that is how the week lands in Heute.
 */
export interface Camera {
  tx: number;
  ty: number;
  px: number;
  py: number;
  dist: number;
  /** Below the horizon, in degrees. */
  pitch: number;
  focal: number;
}

/** What is recorded on the ground is recorded in hundredths of a unit, y down as on a page: text keeps its curves. */
export const PER_UNIT = 100;

const RAD = Math.PI / 180;

/** The page lying `z` above the ground with its origin at (`ox`, `oy`), as the matrix a canvas takes. */
export function planeMatrix(cam: Camera, z: number, ox: number, oy: number): number[] {
  "worklet";
  const c = Math.cos(cam.pitch * RAD);
  const s = Math.sin(cam.pitch * RAD);
  const f = cam.focal;
  const y = oy - cam.ty;
  const a = -c / PER_UNIT;
  const w = y * c - z * s + cam.dist;
  return [
    f / PER_UNIT,
    cam.px * a,
    f * (ox - cam.tx) + cam.px * w,
    0,
    cam.py * a + (f * s) / PER_UNIT,
    cam.py * w - f * (y * s + z * c),
    0,
    a,
    w,
  ];
}

/** How far before the camera a point lies; behind it (or too near to draw) under 0.4. */
export function depthOf(cam: Camera, y: number): number {
  "worklet";
  return (y - cam.ty) * Math.cos(cam.pitch * RAD) + cam.dist;
}

/** Where a point of the ground stands on the screen, and its scale in points a unit. */
export function project(cam: Camera, x: number, y: number, z: number): { x: number; y: number; scale: number } {
  "worklet";
  const c = Math.cos(cam.pitch * RAD);
  const s = Math.sin(cam.pitch * RAD);
  const w = Math.max(0.05, (y - cam.ty) * c - z * s + cam.dist);
  return {
    x: cam.px + (cam.focal * (x - cam.tx)) / w,
    y: cam.py - (cam.focal * ((y - cam.ty) * s + z * c)) / w,
    scale: cam.focal / w,
  };
}

/** The point of the ground under a point of the screen: where the finger is. */
export function groundAt(cam: Camera, sx: number, sy: number): { x: number; y: number } {
  "worklet";
  const c = Math.cos(cam.pitch * RAD);
  const s = Math.sin(cam.pitch * RAD);
  const up = cam.py - sy;
  const y = (up * cam.dist) / Math.max(1, cam.focal * s - up * c);
  return { x: cam.tx + ((sx - cam.px) * (y * c + cam.dist)) / cam.focal, y: cam.ty + y };
}

/** The horizon's height on the screen; far above it once the camera looks down. */
export function horizonOf(cam: Camera): number {
  "worklet";
  return cam.py - cam.focal * Math.tan(Math.min(89.4, cam.pitch) * RAD);
}
