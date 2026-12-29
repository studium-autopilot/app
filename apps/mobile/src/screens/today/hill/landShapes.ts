/** The view from the Österberg: the Swabian Alb, Tübingen in the valley, and the hill with its orchard in the month's colours. */
import { mix, RIVER, TREE_YEAR, type TreePaint } from "../../../ui/tokens";
import { chisel, type SceneFrame, type Shape } from "../scene/drawing";
import type { Light } from "../scene/light";
import { cloudPath, dot, n, steady } from "../scene/pen";
import { heightAt, trailBand } from "./trail";

/** The orchard's trees below the path, the far ones first; none stands before a signpost. */
const ORCHARD: readonly (readonly [x: number, h: number, size: number])[] = [
  [182, 60, 5],
  [133, 45, 5],
  [178, 36, 7],
  [84, 17, 6.4],
  [156, 34, 6.4],
  [41, 5, 7.4],
  [122, 14, 7.6],
  [166, 8, 8.4],
];

export const seasonOf = (month: number) => {
  const paint = TREE_YEAR[month - 1] as TreePaint;
  return { paint, snow: paint.snow, blossom: month === 4, warm: month >= 5 && month <= 9 };
};

/** A round fruit tree on its foot; in blossom in spring, its twigs under snow in winter. */
export function tree(
  frame: SceneFrame,
  light: Light,
  month: number,
  key: string,
  [x, h, r]: readonly [number, number, number],
) {
  const { s } = frame;
  const { X, Y, line } = chisel(frame);
  const { paint, snow, blossom } = seasonOf(month);
  const haze = 0.04 + (h / 90) * 0.18;
  const colour = (value: string) => light.paint(value, haze);
  const trunk: Shape = {
    key: `${key}Trunk`,
    d: line([x, h], [x, h + r * 1.4]),
    stroke: colour(RIVER.nearBark),
    width: r * 0.24 * s,
  };
  const [cx, cy] = [X(x), Y(h + r * 1.75)];
  if (paint.leaf <= 0.3) {
    const twigs = [
      [-0.95, 1.9],
      [-0.5, 2.6],
      [0, 2.8],
      [0.5, 2.5],
      [0.95, 1.85],
    ]
      .map(([dx = 0, dh = 0]) => line([x, h + r * 0.95], [x + dx * r, h + dh * r]))
      .join("");
    return [
      trunk,
      { key: `${key}Haze`, d: cloudPath(cx, cy, r * s, r * s, 8, x), fill: colour(paint.dark), opacity: 0.22 },
      { key: `${key}Twigs`, d: twigs, stroke: colour(RIVER.nearBark), width: r * 0.11 * s },
      ...(snow > 0
        ? [{ key: `${key}Snow`, d: twigs, stroke: colour(RIVER.snow), width: r * 0.09 * s, opacity: 0.5 + snow * 0.4 }]
        : []),
    ] satisfies Shape[];
  }
  const lit = blossom ? mix(RIVER.flowers[1], RIVER.snow, 0.16) : paint.lit;
  const dark = blossom ? mix(RIVER.flowers[1], RIVER.snow, 0.55) : paint.dark;
  return [
    trunk,
    { key: `${key}Dark`, d: cloudPath(cx, cy, r * 1.02 * s, r * 0.98 * s, 9, x), fill: colour(dark) },
    {
      key: `${key}Lit`,
      d: cloudPath(cx - r * 0.24 * s, cy - r * 0.26 * s, r * 0.66 * s, r * 0.58 * s, 8, x + 7),
      fill: colour(mix(lit, dark, 0.8)),
    },
  ] satisfies Shape[];
}

/** What lies far off: the edge of the Alb with the Hohenzollern on its cone, and the town with its lights. */
export function valleyShapes(frame: SceneFrame, light: Light): readonly Shape[] {
  const { s, width, left } = frame;
  const { X, Y, at, line, poly, rect } = chisel(frame);
  // From the picture's own left edge: a wider card shows more of the valley.
  const start = -left / s - 2;
  const alb = light.paint(RIVER.farHill, 0.8);
  const near = light.paint(RIVER.farHill, 0.62);
  const houses: { x: number; w: number; h: number; foot: number; i: number }[] = [];
  for (let row = 0; row < 3; row++)
    for (let x = start - row * 3, i = row * 40; x < 112; i++) {
      const w = 4.6 + steady(i, 71) * 3 + row * 0.8;
      houses.push({ x, w, h: 2.6 + steady(i, 72) * 2.2 + row * 0.5, foot: 45 - row * 5.4 + steady(i, 73) * 1.2, i });
      x += w + (steady(i, 74) > 0.72 ? 2.4 : 0.2);
    }
  const roofs = houses
    .map(({ x, w, h, foot }) => poly([x - 0.4, foot + h], [x + w / 2, foot + h + w * 0.55], [x + w + 0.4, foot + h]))
    .join("");
  const wall = (k: number) =>
    houses
      .filter(({ i }) => i % 3 === k)
      .map(({ x, w, h, foot }) => rect(x, foot, w, h))
      .join("");
  const windows = houses
    .filter(({ i }) => !light.dark || steady(i, 75) > 0.3)
    .map(({ x, w, foot, i }) => rect(x + w * (0.2 + steady(i, 76) * 0.4), foot + 0.9, 0.9, 1.2))
    .join("");
  const church = 58;
  return [
    {
      key: "alb",
      d: `M${at(start, 52)}L${at(start, 64)}Q${at(start + 24, 67)} ${at(8, 62)}L${at(13, 61)}Q${at(20, 71)} ${at(23, 71)}T${at(33, 61)}Q${at(52, 62)} ${at(66, 66)}T${at(104, 66)}L${n(X(150))} ${n(Y(60))}V${n(Y(50))}Z`,
      fill: alb,
    },
    {
      key: "zollern",
      d: rect(20.6, 70, 5, 2.6) + rect(20.8, 71, 1.1, 4) + rect(22.7, 71, 1.2, 5.4) + rect(24.6, 71, 1, 3.6),
      fill: light.paint(RIVER.castleRoof, 0.68),
    },
    {
      key: "foothills",
      d: `M${at(start, 40)}L${at(start, 55)}Q${at(18, 60)} ${at(44, 54)}T${at(112, 60)}L${at(130, 40)}Z`,
      fill: near,
    },
    { key: "valley", d: rect(start, 28, 112 - start, 20), fill: light.paint(RIVER.hill, 0.5) },
    ...[0, 1, 2].map((k) => ({
      key: `houses${k}`,
      d: wall(k),
      fill: light.paint(RIVER.walls[[2, 0, 1][k] ?? 0] ?? RIVER.walls[0], 0.5),
    })),
    { key: "roofs", d: roofs, fill: light.paint(RIVER.roofs[2], 0.42) },
    { key: "nave", d: rect(church - 13, 43, 14, 5), fill: light.paint(RIVER.church, 0.4) },
    {
      key: "naveRoof",
      d: poly([church - 14, 48], [church - 12, 52.4], [church + 1, 52.4], [church + 1, 48]),
      fill: light.paint(RIVER.churchRoof, 0.4),
    },
    { key: "steeple", d: rect(church, 43, 4.4, 14), fill: light.paint(RIVER.church, 0.36) },
    {
      key: "spire",
      d: poly([church - 0.6, 57], [church + 2.2, 66], [church + 5, 57]),
      fill: light.paint(RIVER.spire, 0.36),
    },
    {
      key: "lights",
      d: windows,
      fill: light.dark ? RIVER.glow : light.paint(RIVER.nearBark, 0.5),
      opacity: light.dark ? 0.95 : 0.5,
    },
    {
      key: "river",
      d: line([start, 31.6], [30, 33], [64, 31]),
      stroke: light.waterTop,
      width: Math.max(1, width / 160) * s,
      opacity: 0.8,
    },
  ];
}

/** Three birds over the valley by day, gliding. */
export function birdShapes(frame: SceneFrame, light: Light): readonly Shape[] {
  if (light.night) return [];
  const { at } = chisel(frame);
  const bird = ([x, h, k]: readonly [number, number, number]) =>
    `M${at(x - 3 * k, h + 1.2 * k)}Q${at(x - 1.2 * k, h + 1.8 * k)} ${at(x, h)}Q${at(x + 1.2 * k, h + 1.8 * k)} ${at(x + 3 * k, h + 1.2 * k)}`;
  const flock = [
    [56, 74, 1.1],
    [64, 77, 0.8],
    [49, 71, 0.7],
  ] as const;
  return [
    {
      key: "birds",
      d: flock.map(bird).join(""),
      stroke: light.ink,
      width: 0.7 * frame.s,
      opacity: 0.6,
      move: { kind: "birds", x: 0, y: 0 },
    },
  ];
}

/** The hill itself with its orchard and the tower. */
export function hillShapes(frame: SceneFrame, light: Light, month: number): readonly Shape[] {
  const { s, left } = frame;
  const { X, Y, at, line, poly } = chisel(frame);
  const { paint, snow, blossom, warm } = seasonOf(month);
  const start = -left / s - 2;
  const grass = mix(
    RIVER.snow,
    mix(paint.leaf > 0.3 && month < 9 ? paint.lit : RIVER.hill, RIVER.hill, 0.5),
    snow * 0.9,
  );
  const ridge = trailBand(start, 190, 7);
  const upper = ridge.slice(0, ridge.length / 2);
  const swell = `M${at(start, 0)}L${at(start, 9)}C${at(30, 15)} ${at(70, 6)} ${at(108, 16)}S${at(164, 34)} ${at(190, 30)}L${at(190, 0)}Z`;
  const dots = Array.from({ length: 46 }, (_, i) => {
    const x = start + steady(i, 81) * (188 - start);
    const roof = heightAt(x) - 4;
    return { x, h: 2 + steady(i, 82) * (roof - 4), i };
  });
  const bloom = blossom || warm || month === 10 || month === 11;
  const petals = month >= 10 ? [paint.lit, paint.dark] : [RIVER.snow, RIVER.flowers[1], RIVER.garland[3]];
  return [
    { key: "hill", d: poly([start, 0], ...upper, [190, 0]), fill: light.paint(grass, 0.12) },
    { key: "swell", d: swell, fill: light.paint(mix(light.shade, grass, snow > 0.3 ? 0.07 : 0.12), 0.04) },
    {
      key: "tufts",
      d: dots.map(({ x, h }) => line([x, h], [x - 0.8, h + 1.8]) + line([x, h], [x + 0.9, h + 1.6])).join(""),
      stroke: light.paint(snow > 0.3 ? RIVER.vineyard : mix(grass, RIVER.vineyard, 0.3), 0.05),
      width: 0.45 * s,
      opacity: 0.6,
    },
    ...(bloom
      ? petals.map((colour, k) => ({
          key: `petals${k}`,
          d: dots
            .filter(({ i }) => i % petals.length === k)
            .map(({ x, h }) => dot(X(x + 0.4), Y(h + 1.8), 0.75 * s))
            .join(""),
          fill: light.paint(colour, 0.05),
        }))
      : []),
    ...towerShapes(frame, light),
    ...ORCHARD.flatMap((spot, i) => tree(frame, light, month, `tree${i}`, spot)),
    ...[-22, -58, -96]
      .filter((x) => x > start + 6)
      .flatMap((x, i) => tree(frame, light, month, `far${i}`, [x, 4 + (i % 2) * 3, 7])),
  ];
}

/** The Kaiser-Wilhelm-Turm on the Österberg's top, its lamp lit in the dark. */
function towerShapes(frame: SceneFrame, light: Light): readonly Shape[] {
  const { s } = frame;
  const { X, Y, at, line, poly, rect } = chisel(frame);
  const [x, h] = [163, 81];
  const stone = light.paint(RIVER.church, 0.1);
  const teeth = [0, 1, 2, 3].map((i) => rect(x - 1.4 + i * 4, h + 28.4, 2.6, 2.2)).join("");
  const arch = (ax: number, foot: number, w: number, tall: number) =>
    `M${at(ax, foot)}L${at(ax, foot + tall - w / 2)}Q${at(ax, foot + tall)} ${at(ax + w / 2, foot + tall)}T${at(ax + w, foot + tall - w / 2)}L${at(ax + w, foot)}Z`;
  const glass = light.dark ? RIVER.glow : light.paint(RIVER.nearBark, 0.2);
  return [
    { key: "towerBody", d: poly([x - 0.8, h], [x, h + 24], [x + 12, h + 24], [x + 12.8, h]), fill: stone },
    {
      key: "towerShade",
      d: poly([x + 8.2, h], [x + 8.2, h + 24], [x + 12, h + 24], [x + 12.8, h]),
      fill: light.shade,
      opacity: 0.16,
    },
    { key: "towerCrown", d: rect(x - 1.4, h + 24, 14.8, 4.6) + teeth, fill: light.paint(RIVER.stoneLight, 0.08) },
    {
      key: "towerCourses",
      d: [6, 12, 18].map((y) => line([x, h + y], [x + 12, h + y])).join(""),
      stroke: light.paint(RIVER.stoneDark, 0.25),
      width: 0.4 * s,
      opacity: 0.7,
    },
    { key: "towerDoor", d: arch(x + 4, h, 4, 6), fill: light.paint(RIVER.nearBark, 0.1) },
    { key: "towerGlass", d: arch(x + 4.6, h + 9, 2.8, 5) + arch(x + 4.6, h + 17, 2.8, 4.6), fill: glass },
    {
      key: "towerPole",
      d: line([x + 6, h + 28], [x + 6, h + 41]),
      stroke: light.paint(RIVER.iron, 0.1),
      width: 0.7 * s,
    },
    {
      key: "flag",
      d: `M${at(x + 6, h + 41)}Q${at(x + 10, h + 42.4)} ${at(x + 13, h + 40.6)}T${at(x + 18, h + 40.4)}L${at(x + 18, h + 35.4)}Q${at(x + 15, h + 34.4)} ${at(x + 12, h + 35.8)}T${at(x + 6, h + 36)}Z`,
      fill: light.paint(RIVER.tower, 0.04),
    },
    ...(light.dark ? [{ key: "beacon", d: dot(X(x + 6), Y(h + 29), 5 * s), fill: RIVER.glow, opacity: 0.22 }] : []),
  ];
}
