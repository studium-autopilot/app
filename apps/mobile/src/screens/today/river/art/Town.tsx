import { Path } from "react-native-svg";
import type { Frame } from "../frame";
import type { Light } from "../../scene/light";
import { box, n, steady } from "../../scene/pen";
import { RIVER } from "../../../../ui/tokens";

/** How a house of the Neckarfront is built: its gable to the river, a stepped one, timber-framed, or its long side with dormers. */
type Build = "gable" | "stepped" | "timber" | "eaves" | "burse";

interface House {
  build: Build;
  width: number;
  /** To the eaves. */
  height: number;
  roof: number;
}

/** The row along the river from the Schlossberg to the bridge; the Alte Burse is its one long house. */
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

function roofPath(house: House, x: number, y: number, s: number): string {
  const w = house.width * s;
  const h = house.roof * s;
  if (house.build === "eaves" || house.build === "burse") {
    const inset = Math.min(w * 0.2, 5 * s);
    return `M${n(x - s)} ${n(y + 0.6 * s)}L${n(x + inset)} ${n(y - h)}H${n(x + w - inset)}L${n(x + w + s)} ${n(y + 0.6 * s)}Z`;
  }
  // A gable is wall colour; the roof shows as its two edges.
  return `M${n(x - 1.2 * s)} ${n(y + 1.4 * s)}L${n(x + w / 2)} ${n(y - h - 1.2 * s)}L${n(x + w + 1.2 * s)} ${n(y + 1.4 * s)}L${n(x + w)} ${n(y - 0.4 * s)}L${n(x + w / 2)} ${n(y - h + 1.6 * s)}L${n(x)} ${n(y - 0.4 * s)}Z`;
}

function wallPath(house: House, x: number, y: number, foot: number, s: number): string {
  const w = house.width * s;
  if (house.build === "eaves" || house.build === "burse") return box(x, y, w, foot - y);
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
  if (house.build === "eaves" || house.build === "burse")
    for (let i = 1; i <= Math.floor(house.width / 9); i++)
      spots.push({
        x: x + ((house.width * s) / (Math.floor(house.width / 9) + 1)) * i - 1.15 * s,
        y: y - house.roof * 0.56 * s,
      });
  return spots;
}

/** The Neckarfront from 0.29 of the width on: the houses, their windows and the garden wall at their feet. */
export function Town({
  frame,
  light,
  green,
  cold,
}: {
  frame: Frame;
  light: Light;
  green: { fill: string; share: number };
  cold: boolean;
}) {
  const { width, base, s } = frame;
  const foot = base - WALL * s;
  const paint = (colour: string) => light.paint(colour, HAZE);
  const houses: { house: House; x: number; y: number; i: number }[] = [];
  for (let x = width * 0.29, i = 0; x < width + 2; i++) {
    const house = ROW[i % ROW.length] as House;
    houses.push({ house, x, y: foot - house.height * s, i });
    x += house.width * s - 0.3;
  }
  const by = <T,>(list: readonly T[], key: (i: number) => number, count: number) =>
    Array.from({ length: count }, (_, k) => list.filter((_item, i) => key(i) === k));
  const windows = houses.flatMap(({ house, x, y, i }) =>
    windowsOf(house, x, y, foot, s).map((spot, k) => ({
      ...spot,
      lit: steady(i * 31 + k, 6) < light.windows,
      shutter: house.build !== "burse" && (i % 4 === 1 || i % 4 === 2) ? i % 3 : -1,
    })),
  );
  const window = (spot: { x: number; y: number }) => box(spot.x, spot.y, 2.3 * s, 3.5 * s);
  const long = houses.filter(({ house }) => house.build === "eaves" || house.build === "burse");
  const chimneys = houses.filter(({ i }) => i % 2 === 0);
  const chimney = ({ house, x, y }: (typeof houses)[number]) => ({
    x: x + house.width * 0.68 * s,
    y: y - house.roof * 0.62 * s,
  });
  return (
    <>
      <Path
        d={chimneys.map((spot) => box(chimney(spot).x, chimney(spot).y - 5 * s, 2 * s, 6 * s)).join("")}
        fill={paint(RIVER.timber)}
      />
      {cold ? (
        <Path
          d={chimneys
            .filter(({ i }) => i % 4 === 0)
            .map((spot) => {
              const at = chimney(spot);
              return `M${n(at.x + s)} ${n(at.y - 6 * s)}q${n(-3 * s)} ${n(-4 * s)} ${n(s)} ${n(-7 * s)}t${n(1.5 * s)} ${n(-8 * s)}`;
            })
            .join("")}
          stroke={light.paint(RIVER.cloud, 0.2)}
          strokeWidth={n(1.6 * s)}
          strokeLinecap="round"
          fill="none"
          opacity={light.night ? 0.22 : 0.5}
        />
      ) : null}
      {by(houses, (i) => i % RIVER.walls.length, RIVER.walls.length).map((group, k) => (
        <Path
          key={RIVER.walls[k]}
          d={group.map(({ house, x, y }) => wallPath(house, x, y, foot, s)).join("")}
          fill={paint(RIVER.walls[k] ?? RIVER.walls[0])}
        />
      ))}
      {by(houses, (i) => i % RIVER.roofs.length, RIVER.roofs.length).map((group, k) => (
        <Path
          key={RIVER.roofs[k]}
          d={group
            .filter(({ house }) => house.build !== "stepped")
            .map(({ house, x, y }) => roofPath(house, x, y, s))
            .join("")}
          fill={paint(RIVER.roofs[k] ?? RIVER.roofs[0])}
        />
      ))}
      <Path
        d={houses
          .filter(({ house }) => house.build === "timber")
          .map(({ house, x, y }) => timberPath(house, x, y, s))
          .join("")}
        stroke={paint(RIVER.timber)}
        strokeWidth={n(0.8 * s)}
        fill="none"
      />
      {/* The dormers' little gables, before their windows. */}
      <Path
        d={long
          .flatMap(({ house, x, y }) =>
            windowsOf(house, x, y, foot, s)
              .filter((spot) => spot.y < y)
              .map(
                (spot) =>
                  `M${n(spot.x - 1.2 * s)} ${n(spot.y + 4.4 * s)}v${n(-4.6 * s)}l${n(2.35 * s)} ${n(-2.6 * s)}l${n(2.35 * s)} ${n(2.6 * s)}v${n(4.6 * s)}Z`,
              ),
          )
          .join("")}
        fill={paint(RIVER.quayEdge)}
      />
      {RIVER.shutters.map((colour, k) => (
        <Path
          key={colour}
          d={windows
            .filter((spot) => spot.shutter === k)
            .map(
              (spot) =>
                `${box(spot.x - 1.1 * s, spot.y, 0.9 * s, 3.5 * s)}${box(spot.x + 2.5 * s, spot.y, 0.9 * s, 3.5 * s)}`,
            )
            .join("")}
          fill={paint(colour)}
          opacity={0.8}
        />
      ))}
      <Path
        d={windows
          .filter((spot) => !spot.lit)
          .map(window)
          .join("")}
        fill={light.paint(light.shade, 0.24)}
        opacity={0.62}
      />
      <Path
        d={windows
          .filter((spot) => spot.lit)
          .map(window)
          .join("")}
        fill={RIVER.glow}
      />
      <Path d={box(width * 0.25, foot, width * 0.76, WALL * s)} fill={light.paint(RIVER.gardenWall, 0.22)} />
      <Path d={box(width * 0.25, foot, width * 0.76, 1.1 * s)} fill={light.paint(RIVER.quayEdge, 0.2)} />
      {/* Ivy and bushes hang over the wall. */}
      <Path
        d={Array.from({ length: Math.ceil(width / (17 * s)) }, (_, i) => {
          const x = width * 0.27 + i * 17 * s + steady(i, 51) * 9 * s;
          const wide = (5 + steady(i, 52) * 6) * s;
          return `M${n(x)} ${n(foot + s)}q${n(wide * 0.2)} ${n(-4.4 * s)} ${n(wide * 0.5)} ${n(-3 * s)}q${n(wide * 0.4)} ${n(-1.6 * s)} ${n(wide * 0.5)} ${n(3 * s)}l${n(-wide * 0.2)} ${n((1.6 + steady(i, 53) * 3) * s)}l${n(-wide * 0.3)} ${n(-1.4 * s)}l${n(-wide * 0.24)} ${n(2.4 * s)}Z`;
        }).join("")}
        fill={green.fill}
        opacity={n(0.35 + green.share * 0.6)}
      />
    </>
  );
}
