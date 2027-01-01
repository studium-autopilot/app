/** The old town round the Stiftskirche: a row of houses in the haze, their windows lit in the dark. */
import { RIVER } from "../../../ui/tokens";
import type { Light } from "../scene/light";
import { box, n, steady } from "../scene/pen";
import type { SceneFrame, Shape } from "../scene/drawing";

interface House {
  x: number;
  w: number;
  /** To the eaves. */
  h: number;
  i: number;
}

/** Four of the river's walls, the ones that read against the sandstone. */
const WALLS = [RIVER.walls[0], RIVER.walls[1], RIVER.walls[3], RIVER.walls[6]] as const;

function row(units: number): readonly House[] {
  const houses: House[] = [];
  for (let x = 0, i = 0; x < units; i++) {
    const w = 9 + steady(i, 7) * 6;
    if (houses.length && x + w > units) break;
    houses.push({ x, w, h: 11 + steady(i, 8) * 9, i });
    // Here and there a lane between two houses.
    x += w + (steady(i, 9) > 0.8 ? 5 : 0.4);
  }
  return houses;
}

/** Every third house turns its long side to the square, the others their gable. */
const isLong = ({ i }: House) => i % 3 === 0;

export function townShapes({ width, s, ground, left }: SceneFrame, light: Light): readonly Shape[] {
  const X = (x: number) => left + x * s;
  const houses = row((width - left) / s);
  const at = (x: number, h: number) => `${n(X(x))} ${n(ground - h * s)}`;
  const poly = (...points: readonly (readonly [number, number])[]) => `M${points.map(([x, h]) => at(x, h)).join("L")}Z`;
  const wall = (house: House) => {
    const { x, w, h } = house;
    return isLong(house)
      ? poly([x, 0], [x, h], [x + w, h], [x + w, 0])
      : poly([x, 0], [x, h], [x + w / 2, h + w * 0.62], [x + w, h], [x + w, 0]);
  };
  const roof = (house: House) => {
    const { x, w, h } = house;
    const top = h + w * 0.62;
    return isLong(house)
      ? poly([x - 0.5, h], [x + 1.3, h + 5], [x + w - 1.3, h + 5], [x + w + 0.5, h])
      : poly(
          [x - 0.6, h - 0.4],
          [x + w / 2, top + 1],
          [x + w + 0.6, h - 0.4],
          [x + w - 0.8, h - 0.4],
          [x + w / 2, top - 1.2],
          [x + 0.8, h - 0.4],
        );
  };
  const windows = houses.flatMap(({ x, w, h, i }) =>
    [0.22, 0.6].flatMap((share, column) =>
      [2, 7]
        .filter((sill, floor) => sill + 3 < h && (!light.dark || steady(i * 4 + column * 2 + floor, 4) > 0.45))
        .map((sill) => box(X(x + w * share), ground - (sill + 3) * s, 1.7 * s, 2.5 * s)),
    ),
  );
  return [
    ...WALLS.map((colour, k) => ({
      key: `walls${k}`,
      d: houses
        .filter(({ i }) => i % WALLS.length === k)
        .map(wall)
        .join(""),
      fill: light.paint(colour, 0.62),
    })),
    { key: "roofs", d: houses.map(roof).join(""), fill: light.paint(RIVER.roofs[2], 0.6) },
    {
      key: "windows",
      d: windows.join(""),
      fill: light.dark ? RIVER.glow : light.paint(RIVER.nearBark, 0.62),
      opacity: light.dark ? 0.75 : 0.7,
    },
  ];
}
