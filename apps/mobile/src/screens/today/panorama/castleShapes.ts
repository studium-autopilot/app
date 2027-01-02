/** The Schlossberg with its terraces and Hohentübingen on top, and the ridge far behind the other end of the town. */
import { RIVER } from "../../../ui/tokens";
import { grassOf } from "../hill/landShapes";
import type { Frame } from "../river/frame";
import type { Shape } from "../scene/drawing";
import type { Light } from "../scene/light";
import { box, n } from "../scene/pen";

export function castleShapes({ width: w, base, s }: Frame, light: Light, month: number): readonly Shape[] {
  const grass = grassOf(month);
  const left = w * 0.05;
  const wide = w * 0.36;
  const x = left + wide * 0.3;
  const y = base - 44 * s;
  const length = 50 * s;
  const stone = light.paint(RIVER.castle, 0.38);
  const roof = light.paint(RIVER.castleRoof, 0.38);
  const at = (px: number, py: number) => `${n(px)} ${n(py)}`;
  const towers = [x - 3 * s, x + length - 5 * s];
  const terrace = (k: number) =>
    `M${at(-w * 0.02 + k * wide * 0.4, base - (8 + k * 34) * s)}Q${at(left + wide * 0.4, base - (20 + k * 34) * s)} ${at(w * 0.5 - k * wide * 0.36, base - (4 + k * 30) * s)}`;
  return [
    {
      key: "ridge",
      d: `M${at(w * 0.62, base)}C${at(w * 0.76, base - 30 * s)} ${at(w * 0.88, base - 44 * s)} ${at(w * 1.04, base - 34 * s)}V${base}Z`,
      fill: light.paint(grass, 0.62),
    },
    {
      key: "castleHill",
      d: `M${at(-w * 0.06, base)}C${at(w * 0.02, base - 34 * s)} ${at(left + wide * 0.3, base - 49 * s)} ${at(left + wide * 0.55, base - 45 * s)}S${at(left + wide, base - 14 * s)} ${at(w * 0.56, base)}Z`,
      fill: light.paint(grass, 0.34),
    },
    {
      key: "terraces",
      d: [0.24, 0.42, 0.6].map(terrace).join(""),
      stroke: light.paint(RIVER.vineyard, 0.42),
      width: 0.8 * s,
      dash: `${n(2 * s)} ${n(1.6 * s)}`,
      opacity: 0.7,
    },
    { key: "castle", d: box(x, y - 7 * s, length, 14 * s), fill: stone },
    {
      key: "castleRoof",
      d: `M${at(x - s, y - 6.6 * s)}l${at(4.4 * s, -6.6 * s)}h${n(length - 6.8 * s)}l${at(4.4 * s, 6.6 * s)}Z`,
      fill: roof,
    },
    {
      key: "castleGable",
      d: `M${at(x + length * 0.44, y + 7 * s)}v${n(-20 * s)}l${at(3.6 * s, -5 * s)}l${at(3.6 * s, 5 * s)}v${n(20 * s)}Z`,
      fill: stone,
    },
    {
      key: "castleTowers",
      d: towers.map((tower) => box(tower, y - 10 * s, 8 * s, 18 * s)).join(""),
      fill: light.paint(RIVER.castle, 0.3),
    },
    {
      key: "towerRoofs",
      d: towers
        .map(
          (tower) =>
            `M${at(tower - s, y - 10 * s)}q${at(1.4 * s, -6 * s)} ${at(5 * s, -9 * s)}q${at(3.6 * s, 3 * s)} ${at(5 * s, 9 * s)}Z`,
        )
        .join(""),
      fill: roof,
    },
    {
      key: "castleWindows",
      d: Array.from({ length: 7 }, (_, i) => box(x + (8 + i * 5.2) * s, y - 2.6 * s, 1.5 * s, 2.6 * s)).join(""),
      fill: light.dark ? RIVER.glow : light.paint(RIVER.castleRoof, 0.5),
      opacity: light.dark ? 0.75 : 0.8,
    },
  ];
}
