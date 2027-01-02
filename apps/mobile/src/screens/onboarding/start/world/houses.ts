import { RIVER } from "../../../../ui/tokens";
import type { Light } from "../../../today/scene/light";
import { box, n, steady } from "../../../today/scene/pen";
import type { Brush, TownFrame } from "./brush";

type Build = "gable" | "stepped" | "timber" | "eaves" | "burse";

interface House {
  build: Build;
  width: number;
  /** To the eaves. */
  height: number;
  roof: number;
}

/** The row along the river from the Schlossberg on; the Alte Burse is its one long house. */
const ROW: readonly House[] = [
  { build: "gable", width: 15, height: 17, roof: 11 },
  { build: "timber", width: 17, height: 21, roof: 13 },
  { build: "eaves", width: 21, height: 19, roof: 9 },
  { build: "gable", width: 13, height: 25, roof: 10 },
  { build: "burse", width: 38, height: 23, roof: 15 },
  { build: "stepped", width: 15, height: 21, roof: 13 },
  { build: "gable", width: 17, height: 17, roof: 12 },
  { build: "timber", width: 14, height: 24, roof: 11 },
  { build: "eaves", width: 24, height: 22, roof: 10 },
  { build: "gable", width: 16, height: 26, roof: 12 },
  { build: "stepped", width: 17, height: 18, roof: 14 },
  { build: "timber", width: 18, height: 20, roof: 13 },
  { build: "gable", width: 13, height: 22, roof: 10 },
];
/** The houses stand behind the garden wall. */
const WALL = 7;
const HAZE = 0.34;

const long = (house: House) => house.build === "eaves" || house.build === "burse";

function roofPath(house: House, x: number, y: number, s: number): string {
  const w = house.width * s;
  const h = house.roof * s;
  if (long(house)) {
    const inset = Math.min(w * 0.2, 5 * s);
    return `M${n(x - s)} ${n(y + 0.6 * s)}L${n(x + inset)} ${n(y - h)}H${n(x + w - inset)}L${n(x + w + s)} ${n(y + 0.6 * s)}Z`;
  }
  // A gable is wall colour; the roof shows as its two edges.
  return `M${n(x - 1.2 * s)} ${n(y + 1.4 * s)}L${n(x + w / 2)} ${n(y - h - 1.2 * s)}L${n(x + w + 1.2 * s)} ${n(y + 1.4 * s)}L${n(x + w)} ${n(y - 0.4 * s)}L${n(x + w / 2)} ${n(y - h + 1.6 * s)}L${n(x)} ${n(y - 0.4 * s)}Z`;
}

function wallPath(house: House, x: number, y: number, foot: number, s: number): string {
  const w = house.width * s;
  if (long(house)) return box(x, y, w, foot - y);
  const h = house.roof * s;
  if (house.build !== "stepped")
    return `M${n(x)} ${n(foot)}V${n(y)}L${n(x + w / 2)} ${n(y - h)}L${n(x + w)} ${n(y)}V${n(foot)}Z`;
  const step = w / 7;
  const rise = h / 3;
  return `M${n(x)} ${n(foot)}V${n(y)}h${n(step)}v${n(-rise)}h${n(step)}v${n(-rise)}h${n(step)}v${n(-rise)}h${n(step)}v${n(rise)}h${n(step)}v${n(rise)}h${n(step)}v${n(rise)}h${n(step)}V${n(foot)}Z`;
}

/** Posts, rails and braces between the eaves and the middle floor. */
function timberPath(house: House, x: number, y: number, s: number): string {
  const w = house.width * s;
  const h = house.roof * s;
  const floor = 7 * s;
  return `M${n(x)} ${n(y)}h${n(w)}M${n(x)} ${n(y + floor)}h${n(w)}M${n(x + w / 2)} ${n(y)}v${n(-h * 0.8)}M${n(x + w * 0.27)} ${n(y - h * 0.42)}h${n(w * 0.46)}M${n(x + 0.8 * s)} ${n(y + floor)}l${n(3 * s)} ${n(-floor)}M${n(x + w - 0.8 * s)} ${n(y + floor)}l${n(-3 * s)} ${n(-floor)}`;
}

function windowsOf(house: House, x: number, y: number, foot: number, s: number) {
  const columns = house.build === "burse" ? 7 : house.width > 20 ? 4 : house.width > 15 ? 3 : 2;
  const gap = (house.width * s) / (columns + 1);
  const spots: { x: number; y: number }[] = [];
  for (let wy = y + 2 * s; wy < foot - 4 * s; wy += 7 * s)
    for (let column = 1; column <= columns; column++) spots.push({ x: x + gap * column - 1.15 * s, y: wy });
  if (house.build === "gable" || house.build === "stepped")
    spots.push({ x: x + (house.width * s) / 2 - 1.15 * s, y: y - house.roof * 0.42 * s });
  if (long(house))
    for (let i = 1; i <= Math.floor(house.width / 9); i++)
      spots.push({
        x: x + ((house.width * s) / (Math.floor(house.width / 9) + 1)) * i - 1.15 * s,
        y: y - house.roof * 0.56 * s,
      });
  return spots;
}

/** The houses along the river, their windows and the garden wall at their feet. */
export function drawHouses(brush: Brush, frame: TownFrame, light: Light, cold: boolean): void {
  const { width, base, s } = frame;
  const foot = base - WALL * s;
  const paint = (colour: string) => light.paint(colour, HAZE);
  const houses: { house: House; x: number; y: number; i: number }[] = [];
  for (let x = width * 0.29, i = 0; x < width + 2; i++) {
    const house = ROW[i % ROW.length] as House;
    houses.push({ house, x, y: foot - house.height * s, i });
    x += house.width * s - 0.3;
  }
  const chimneys = houses.filter(({ i }) => i % 2 === 0);
  const chimney = ({ house, x, y }: (typeof houses)[number]) => ({
    x: x + house.width * 0.68 * s,
    y: y - house.roof * 0.62 * s,
  });
  brush.fill(
    chimneys.map((one) => box(chimney(one).x, chimney(one).y - 5 * s, 2 * s, 6 * s)).join(""),
    paint(RIVER.timber),
  );
  if (cold)
    brush.line(
      chimneys
        .filter(({ i }) => i % 4 === 0)
        .map((one) => {
          const at = chimney(one);
          return `M${n(at.x + s)} ${n(at.y - 6 * s)}q${n(-3 * s)} ${n(-4 * s)} ${n(s)} ${n(-7 * s)}t${n(1.5 * s)} ${n(-8 * s)}`;
        })
        .join(""),
      light.paint(RIVER.cloud, 0.2),
      1.6 * s,
      light.night ? 0.22 : 0.5,
    );
  RIVER.walls.forEach((colour, k) => {
    const group = houses.filter(({ i }) => i % RIVER.walls.length === k);
    brush.fill(group.map(({ house, x, y }) => wallPath(house, x, y, foot, s)).join(""), paint(colour));
  });
  RIVER.roofs.forEach((colour, k) => {
    const group = houses.filter(({ house, i }) => i % RIVER.roofs.length === k && house.build !== "stepped");
    brush.fill(group.map(({ house, x, y }) => roofPath(house, x, y, s)).join(""), paint(colour));
  });
  brush.line(
    houses
      .filter(({ house }) => house.build === "timber")
      .map(({ house, x, y }) => timberPath(house, x, y, s))
      .join(""),
    paint(RIVER.timber),
    0.8 * s,
  );
  const windows = houses.flatMap(({ house, x, y, i }) =>
    windowsOf(house, x, y, foot, s).map((spot, k) => ({
      ...spot,
      dormer: long(house) && spot.y < y,
      lit: steady(i * 31 + k, 6) < light.windows,
      shutter: house.build !== "burse" && (i % 4 === 1 || i % 4 === 2) ? i % 3 : -1,
    })),
  );
  brush.fill(
    windows
      .filter((spot) => spot.dormer)
      .map(
        (spot) =>
          `M${n(spot.x - 1.2 * s)} ${n(spot.y + 4.4 * s)}v${n(-4.6 * s)}l${n(2.35 * s)} ${n(-2.6 * s)}l${n(2.35 * s)} ${n(2.6 * s)}v${n(4.6 * s)}Z`,
      )
      .join(""),
    paint(RIVER.quayEdge),
  );
  RIVER.shutters.forEach((colour, k) =>
    brush.fill(
      windows
        .filter((spot) => spot.shutter === k)
        .map(
          (spot) =>
            `${box(spot.x - 1.1 * s, spot.y, 0.9 * s, 3.5 * s)}${box(spot.x + 2.5 * s, spot.y, 0.9 * s, 3.5 * s)}`,
        )
        .join(""),
      paint(colour),
      0.8,
    ),
  );
  const panes = (lit: boolean) =>
    windows
      .filter((spot) => spot.lit === lit)
      .map((spot) => box(spot.x, spot.y, 2.3 * s, 3.5 * s))
      .join("");
  brush.fill(panes(false), light.paint(light.shade, 0.24), 0.62);
  brush.fill(panes(true), RIVER.glow);
  brush.fill(box(width * 0.25, foot, width * 0.76, WALL * s), light.paint(RIVER.gardenWall, 0.22));
  brush.fill(box(width * 0.25, foot, width * 0.76, 1.1 * s), light.paint(RIVER.quayEdge, 0.2));
}
