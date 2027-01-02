/** Hohentübingen from the Neckar: the squat round tower, the long wing under its huge roof, and lower the five-sided tower. */
import { FRONT, mix, RIVER } from "../../../ui/tokens";
import { grassOf, roofOf, seasonOf } from "../hill/landShapes";
import { chisel, type SceneFrame, type Shape } from "../scene/drawing";
import type { Light } from "../scene/light";
import { cloudPath, steady } from "../scene/pen";
import { facade } from "./frontShapes";

/** Its length, and how high its roof stands over the hilltop, in its own measure. */
export const CASTLE = { length: 112, tall: 31 } as const;

/** The Schlossberg under it, with its terraced gardens and the trees round the walls. */
export function castleHillShapes(frame: SceneFrame, light: Light, month: number): readonly Shape[] {
  const { s, ground } = frame;
  const { at, line } = chisel(frame);
  const grass = grassOf(month);
  const foot = (ground - frame.height) / s;
  const slope = `M${at(-60, foot)}L${at(-60, -16)}C${at(-36, -8)} ${at(-14, 2)} ${at(14, 2)}L${at(86, 1)}C${at(104, -3)} ${at(122, -12)} ${at(150, -30)}L${at(190, foot)}Z`;
  return [
    { key: "castleHill", d: slope, fill: light.paint(grass, 0.16) },
    {
      key: "terraces",
      d: [-14, -20, -26]
        .map((h, k) => `M${at(-44 + k * 4, h - 5)}Q${at(30, h + 4)} ${at(112 + k * 10, h - 5)}`)
        .join(""),
      stroke: light.paint(RIVER.quay, 0.3),
      width: 0.9 * s,
      opacity: 0.5,
    },
    { key: "castlePath", d: line([88, -1], [96, -7]), stroke: light.paint(RIVER.quayEdge, 0.2), width: 1.2 * s },
  ];
}

export function castleShapes(frame: SceneFrame, light: Light, month: number): readonly Shape[] {
  const { s } = frame;
  const { at, line, poly, rect } = chisel(frame);
  const wall = facade(light, FRONT.castleWall, 0.1);
  const stone = facade(light, FRONT.castleStone, 0.12);
  const tiles = facade(light, roofOf(FRONT.castleRoof, month), 0.1);
  const dark = light.dark ? light.paint(RIVER.iron, 0.2) : light.paint(RIVER.timber, 0.16);
  const glass = light.dark ? RIVER.glow : light.paint(FRONT.pane, 0.16);
  const shapes: Shape[] = [];
  const add = (key: string, d: string, more: Omit<Shape, "key" | "d">) => void shapes.push({ key, d, ...more });
  const columns = (from: number, to: number, count: number, draw: (x: number, i: number) => string) =>
    Array.from({ length: count }, (_, i) => draw(from + ((to - from) * i) / (count - 1), i)).join("");

  // The west wing, seen past the round tower.
  add("westRoof", poly([1, 14.6], [8, 25], [40, 27], [40, 14.6]), {
    fill: facade(light, roofOf(FRONT.roofs.brown, month), 0.16),
  });
  add("westWall", poly([2.4, -4], [2.4, 15], [40, 15], [40, -4]), { fill: stone });
  add(
    "westWindows",
    columns(4.6, 11, 4, (x) => rect(x, 11.4, 1, 1.9)),
    { fill: glass },
  );

  // The long wing: a sloping stone foot, a plain wall, and right under the eaves the band of windows in its timber.
  add("wingFoot", poly([33, -8], [35, 7.4], [87, 7.4], [89.4, -8]), { fill: stone });
  add("wingWall", rect(35, 7, 52, 12.4), { fill: wall });
  add("wingBand", rect(34.4, 14, 53.2, 5.2), { fill: dark });
  add(
    "wingPosts",
    columns(35.4, 86, 23, (x) => rect(x, 14.5, 0.75, 4.2)),
    { fill: wall },
  );
  add(
    "wingWindows",
    columns(38, 83.6, 11, (x) => rect(x, 9.2, 1.5, 2.6)),
    { fill: glass },
  );
  add(
    "wingLights",
    columns(36.3, 84.6, 22, (x, i) => (!light.dark || steady(i, 57) > 0.4 ? rect(x, 15.2, 1.2, 2.8) : "")),
    { fill: glass },
  );
  add(
    "wingSlits",
    columns(40, 82, 7, (x) => rect(x, 2.8, 0.8, 1.8)),
    { fill: dark },
  );
  add("wingRoof", poly([32.8, 18.8], [37.6, CASTLE.tall], [83, CASTLE.tall], [89.2, 18.8]), { fill: tiles });
  add("wingRidge", line([37.6, CASTLE.tall], [83, CASTLE.tall]), {
    stroke: facade(light, FRONT.roofs.brown, 0.1),
    width: 0.7 * s,
  });
  add("wingTiles", line([36.4, 24], [86, 24]) + line([37, 27.6], [84.6, 27.6]), {
    stroke: light.shade,
    width: 0.4 * s,
    opacity: 0.22,
  });
  add(
    "wingDormers",
    columns(42, 79, 7, (x) => poly([x, 21.2], [x + 1, 23], [x + 2, 21.2])) +
      columns(46, 75, 5, (x) => poly([x, 25.2], [x + 0.9, 26.8], [x + 1.8, 25.2])),
    { fill: dark },
  );
  add("wingShade", poly([83, CASTLE.tall], [89.2, 18.8], [85.4, 18.8], [80.4, CASTLE.tall]), {
    fill: light.shade,
    opacity: 0.16,
  });

  // The round tower before its corner, as wide as it is high.
  add("roundBody", `M${at(12.4, -9)}L${at(14, 15)}Q${at(23.6, 13.4)} ${at(33, 15)}L${at(34.6, -9)}Z`, { fill: stone });
  add("roundShade", `M${at(27.6, -9)}L${at(27.4, 14.3)}Q${at(30.6, 14.4)} ${at(33, 15)}L${at(34.6, -9)}Z`, {
    fill: light.shade,
    opacity: 0.2,
  });
  add("roundLight", `M${at(14.4, -9)}L${at(15.6, 14.4)}L${at(18, 14.2)}L${at(17.2, -9)}Z`, {
    fill: RIVER.snow,
    opacity: light.dark ? 0.06 : 0.22,
  });
  add(
    "roundSlits",
    rect(18.8, 9.6, 1.5, 1.7) + rect(24, 9.3, 1.5, 1.7) + rect(29, 9.6, 1.4, 1.7) + rect(21.4, 2, 1.4, 1.5),
    { fill: light.dark ? RIVER.glow : dark },
  );
  add("roundRoof", `M${at(12, 14.2)}L${at(23.5, 27.4)}L${at(35, 14.2)}Q${at(23.5, 11.8)} ${at(12, 14.2)}Z`, {
    fill: tiles,
  });
  add("roundRoofShade", `M${at(23.5, 27.4)}L${at(35, 14.2)}Q${at(31, 13.2)} ${at(26.6, 13)}Z`, {
    fill: light.shade,
    opacity: 0.2,
  });

  // The gate side: the wall goes down to the five-sided tower, with the way in through it.
  add("gateWall", poly([86.6, -8], [86.6, 5], [90, 5], [90, 2.4], [98, 0.6], [98, -12]), { fill: stone });
  add("gate", `M${at(90.8, -7)}L${at(90.8, -3)}Q${at(92.4, -0.4)} ${at(94, -3)}L${at(94, -7)}Z`, {
    fill: light.dark ? RIVER.glow : dark,
  });
  add("fiveBody", poly([96.4, -15], [97, 6.6], [103, 6.2], [111, 6.6], [111.8, -15]), { fill: wall });
  add("fiveShade", poly([103, 6.2], [111, 6.6], [111.8, -15], [103, -15]), { fill: light.shade, opacity: 0.14 });
  add(
    "fiveQuoins",
    [-12, -8.6, -5.2, -1.8, 1.6]
      .map((h) => rect(96.6, h, 1.4, 1.6) + rect(110, h, 1.5, 1.6) + rect(102.4, h, 1.2, 1.6))
      .join(""),
    { fill: stone },
  );
  add(
    "fiveWindows",
    [98.9, 105.4, 108].map((x) => rect(x, 2.4, 1.3, 2.2)).join("") +
      [99, 106.4].map((x) => rect(x, -3.4, 1.3, 2.1)).join(""),
    { fill: glass },
  );
  add("fiveRoof", poly([94.9, 6], [103.4, 17.6], [105, 17.6], [113.3, 6]), { fill: tiles });
  add("fiveRoofShade", poly([105, 17.6], [113.3, 6], [103.4, 5.8], [104, 17.6]), { fill: light.shade, opacity: 0.18 });
  return shapes;
}

/** The trees and gardens round its foot, before its walls. */
export function castleTreeShapes(frame: SceneFrame, light: Light, month: number): readonly Shape[] {
  const { s, ground, left } = frame;
  const { paint, snow } = seasonOf(month);
  const bushes = Array.from({ length: 30 }, (_, i) => {
    const x = -30 + i * 5.4 + steady(i, 51) * 3;
    const top = x < 10 ? -3.6 - (10 - x) * 0.28 : x < 84 ? -5.4 : -9 - (x - 84) * 0.34;
    return cloudPath(
      left + x * s,
      ground - (top - steady(i, 52) * 2.4) * s,
      (4 + steady(i, 53) * 2.2) * s,
      (3.2 + steady(i, 54) * 2) * s,
      8,
      i + 40,
    );
  });
  const leaf = mix(RIVER.snow, mix(paint.dark, RIVER.hill, 0.55), snow * 0.45);
  return [
    {
      key: "castleTreesBack",
      d: bushes.filter((_, i) => i % 2 === 0).join(""),
      fill: light.paint(mix(leaf, RIVER.vineyard, 0.5), 0.14),
    },
    { key: "castleTrees", d: bushes.filter((_, i) => i % 2 === 1).join(""), fill: light.paint(leaf, 0.1) },
  ];
}
