import { mix, RIVER, TREE_YEAR, type TreePaint } from "../../../../ui/tokens";
import type { Light } from "../../../today/scene/light";
import { cloudPath, dot, n, steady } from "../../../today/scene/pen";
import type { Brush, TownFrame } from "./brush";
import { drawHouses } from "./houses";
import { drawChurch, drawHills, drawTower } from "./landmarks";

const BOUGHS: readonly (readonly [from: number, dx: number, dy: number])[] = [
  [1.2, -0.84, -0.85],
  [1.05, 0.86, -0.9],
  [0.7, -0.66, -1.05],
  [0.55, 0.62, -1.1],
  [0.15, -0.34, -1.05],
  [0.05, 0.32, -1.1],
];

/** One plane tree of the Platanenallee in the colours of its month. */
function drawTree(brush: Brush, frame: TownFrame, light: Light, paint: TreePaint, x: number, i: number): void {
  const { base, s } = frame;
  const height = (39 + steady(i, 8) * 6) * s;
  const r = 13.5 * s;
  const top = base - height;
  const cy = top + r * 1.28;
  const colour = (value: string) => light.paint(value, 0.12);
  const trunk = colour(RIVER.nearBark);
  brush.fill(
    `M${n(x - 1.5 * s)} ${base}L${n(x - 0.6 * s)} ${n(cy + r * 0.2)}h${n(1.2 * s)}L${n(x + 1.5 * s)} ${base}Z`,
    trunk,
  );
  const boughs = BOUGHS.map(
    ([from, dx, dy]) =>
      `M${n(x)} ${n(cy + from * r)}Q${n(x + dx * r * 0.7)} ${n(cy + (from + dy * 0.4) * r)} ${n(x + dx * r)} ${n(cy + (from + dy) * r)}`,
  ).join("");
  if (paint.leaf <= 0.3) {
    brush.fill(cloudPath(x, cy, r * 0.9, r * 1.24, 9, i), colour(paint.dark), 0.2);
    brush.line(`${boughs}M${n(x)} ${n(cy + r)}V${n(cy - r * 1.12)}`, trunk, 0.8 * s);
    if (paint.snow > 0) brush.line(boughs, colour(RIVER.snow), 0.6 * s, 0.9 * paint.snow);
    return;
  }
  brush.fill(cloudPath(x, cy + r * 0.34, r * 0.96, r * 0.98, 9, i), colour(mix(light.shade, paint.dark, 0.2)));
  brush.fill(cloudPath(x, cy, r * 0.98, r * 1.16, 10, i + 40), colour(paint.dark));
  brush.fill(
    cloudPath(x - r * 0.18, cy - r * 0.24, r * 0.68, r * 0.8, 8, i + 80),
    colour(mix(paint.lit, paint.dark, 0.45)),
  );
  brush.fill(
    cloudPath(x - r * 0.28, cy - r * 0.48, r * 0.38, r * 0.42, 7, i + 120),
    colour(mix(paint.lit, paint.dark, 0.9)),
  );
  if (paint.leaf < 0.8) brush.line(boughs, trunk, 0.8 * s, 0.7);
}

/** The trees of the avenue stand where the picture has room for them: beside the town, never before it. */
const TREES = [0.03, 0.1, 0.17, 0.235] as const;

export function drawTown(brush: Brush, frame: TownFrame, light: Light, at: { month: number; minute: number }): void {
  drawHills(brush, frame, light);
  drawChurch(brush, frame, light, at.minute);
  drawHouses(brush, frame, light, at.month >= 11 || at.month <= 3);
  drawTower(brush, frame, light);
  const paint = TREE_YEAR[at.month - 1] as TreePaint;
  TREES.forEach((share, i) => drawTree(brush, frame, light, paint, frame.width * share, i));
}

const STARS = 70;

/** What stands in the sky over the town: a few clouds by day, the stars at night. `height` is the sky's own. */
export function drawHeavens(
  brush: Brush,
  width: number,
  height: number,
  s: number,
  light: Light,
  /** Left of `x` and below `y` words stand in the sky: a bright star among them looks like a stray dot on a letter. */
  words: { x: number; y: number },
): void {
  if (light.night) {
    for (let i = 0; i < STARS; i++) {
      const [x, y] = [steady(i, 11) * width, steady(i, 12) * height * 0.8];
      const among = x < words.x && y > words.y;
      brush.fill(
        dot(x, y, (0.5 + steady(i, 13) * (among ? 0.2 : 0.7)) * s),
        RIVER.snow,
        among ? 0.16 : 0.3 + steady(i, 14) * 0.5,
      );
    }
    return;
  }
  const fill = light.paint(RIVER.cloud, light.dark ? 0.45 : 0.04);
  for (const [x, y, r, i] of [
    [0.13, 0.7, 30, 60],
    [0.86, 0.6, 24, 61],
    [0.6, 0.78, 20, 62],
  ] as const) {
    brush.fill(cloudPath(width * x, height * y, r * s, 5 * s, 11, i), fill, 0.75);
    brush.fill(cloudPath(width * x + 8 * s, height * y - 4.4 * s, r * 0.46 * s, 5 * s, 8, i + 10), fill, 0.75);
  }
}
