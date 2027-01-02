/** Path helpers of Heute's drawings. */

/** Two decimals: shorter paths, and no difference at any screen's density. */
export const n = (value: number): number => Math.round(value * 100) / 100;

/** A steady pseudo-random share for the `i`-th thing of a kind: the same town and trees on every launch. */
export function steady(i: number, kind: number): number {
  const value = Math.sin(i * 127.1 + kind * 311.7) * 43758.5453;
  return value - Math.floor(value);
}

/** A closed outline of `bumps` round bulges along an ellipse: a crown, a cloud, a bush. */
export function cloudPath(cx: number, cy: number, rx: number, ry: number, bumps: number, seed: number): string {
  const points = Array.from({ length: bumps }, (_, i) => {
    const angle = ((i + (steady(seed * 13 + i, 1) - 0.5) * 0.5) / bumps) * 2 * Math.PI - Math.PI / 2;
    const reach = 0.93 + steady(seed * 13 + i, 2) * 0.12;
    return [cx + Math.cos(angle) * rx * reach, cy + Math.sin(angle) * ry * reach] as const;
  });
  const [first] = points;
  if (!first) return "";
  let path = `M${n(first[0])} ${n(first[1])}`;
  points.forEach((from, i) => {
    const to = points[(i + 1) % points.length] ?? first;
    const chord = Math.hypot(to[0] - from[0], to[1] - from[1]);
    path += `A${n(chord * 0.62)} ${n(chord * 0.62)} 0 0 1 ${n(to[0])} ${n(to[1])}`;
  });
  return `${path}Z`;
}

export const box = (x: number, y: number, width: number, height: number): string =>
  `M${n(x)} ${n(y)}h${n(width)}v${n(height)}h${n(-width)}Z`;

export const dot = (cx: number, cy: number, r: number): string =>
  `M${n(cx - r)} ${n(cy)}a${n(r)} ${n(r)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-2 * r)} 0Z`;

/** The lit part of the moon at `phase` (0 new, 0.5 full), `r` large, around 0/0. */
export function moonPath(phase: number, r: number): string {
  const waxing = phase < 0.5;
  const terminator = Math.cos(phase * 2 * Math.PI) * r;
  // The outer half circle on the lit side, then back along the edge of the shadow.
  const crescent = terminator > 0;
  return `M0 ${n(-r)}A${n(r)} ${n(r)} 0 0 ${waxing ? 1 : 0} 0 ${n(r)}A${n(Math.abs(terminator))} ${n(r)} 0 0 ${crescent === waxing ? 0 : 1} 0 ${n(-r)}Z`;
}
