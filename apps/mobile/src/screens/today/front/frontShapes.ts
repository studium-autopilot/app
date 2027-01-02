/** Tübingen's Neckarfront: the Hölderlinturm and the gables beside it, shoulder to shoulder over the river wall. */
import { FRONT, mix, RIVER } from "../../../ui/tokens";
import { chisel, type SceneFrame, type Shape } from "../scene/drawing";
import { inside, type Light } from "../scene/light";
import { cloudPath, dot, steady } from "../scene/pen";
import { roofOf, seasonOf } from "../hill/landShapes";
import { rowTo, TOWER_WIDTH, type Placed } from "./houses";

const FLOOR = 5.7;

/** A wall in this light: at night the lamps on the quay keep some of its colour. */
export const facade = (light: Light, colour: string, haze = 0.03) =>
  light.dark ? inside(light, colour, 0.3) : light.paint(colour, haze);

interface Pane {
  x: number;
  h: number;
  w: number;
  tall: number;
  shutters: string | null;
}

/** The windows of a house, floor by floor, and the small ones under its ridge. */
function panesOf({ x, w, h, top, columns, shutters, long, i }: Placed): readonly Pane[] {
  const floors = Math.max(1, Math.floor((h - 1.4) / FLOOR));
  const foot = h - floors * FLOOR;
  const pane = Math.min(1.75, (w - 1.4) / columns / 2.5);
  const row = (count: number, from: number, to: number, sill: number, size = 1): Pane[] =>
    Array.from({ length: count }, (_, k) => ({
      x: from + ((to - from) * (k + 0.5)) / count - (pane * size) / 2,
      h: sill,
      w: pane * size,
      tall: 3.1 * size,
      shutters,
    }));
  const walls = Array.from({ length: floors }, (_, floor) =>
    row(columns, x + 0.6, x + w - 0.6, foot + floor * FLOOR + 1.15).map((one) =>
      // The ground floor looks onto the garden: here and there a door instead of its shutters.
      floor === 0 && i % 2 === 0 ? { ...one, shutters: null } : one,
    ),
  ).flat();
  if (long) return walls;
  const middle = x + w / 2;
  const half = w * 0.27;
  return [
    ...walls,
    ...row(w > 12 ? 2 : 1, middle - half, middle + half, h + 1, 0.86),
    ...(top > 8.8
      ? row(1, middle - 2, middle + 2, h + top * 0.56, 0.62).map((one) => ({ ...one, shutters: null }))
      : []),
  ];
}

export function frontShapes(frame: SceneFrame, light: Light, month: number, church: SceneFrame): readonly Shape[] {
  const { s, width, left } = frame;
  const { line, poly, rect } = chisel(frame);
  // The church's ends in the front's own measure, and how high it stands over the quay.
  const [from, to] = [6, 150].map((x) => (church.left + x * church.s - left) / s) as [number, number];
  const row = rowTo((width - left) / s, [from, to]);
  const terrace = (frame.ground - church.ground) / s;
  const shapes: Shape[] = [];
  const add = (key: string, d: string, more: Omit<Shape, "key" | "d">) => {
    if (d) shapes.push({ key, d, ...more });
  };
  const each = (houses: readonly Placed[], draw: (house: Placed) => string) => houses.map(draw).join("");
  const group = <T extends string>(of: (house: Placed) => T) => [...new Set(row.map(of))];
  const gabled = row.filter(({ long }) => !long);

  // The churchyard's wall, on which the church stands over the low roofs.
  add("terrace", rect(from - 2, 0, to - from + 6, terrace), { fill: facade(light, FRONT.stone, 0.1) });
  add("terraceEdge", rect(from - 2, terrace - 1, to - from + 6, 1), { fill: facade(light, RIVER.quayEdge, 0.08) });

  // The roofs run back from their gables: seen from the island, a strip of each stands over its neighbour.
  for (const colour of group(({ roof }) => roof)) {
    const own = row.filter(({ roof }) => roof === colour);
    add(
      `roofs${colour}`,
      each(own, ({ x, w, h, top, long }) =>
        long
          ? poly([x - 0.7, h - 0.3], [x + 1.6, h + top], [x + w - 1.6, h + top], [x + w + 0.7, h - 0.3])
          : poly(
              [x + w / 2, h + top + 0.8],
              [x + w / 2 + 4.6, h + top + 0.8],
              [x + w + 3.6, h + 1.2],
              [x + w, h - 0.4],
            ),
      ),
      { fill: facade(light, roofOf(colour, month), 0.08) },
    );
  }
  add(
    "chimneys",
    each(row, ({ x, w, h, top, i }) =>
      i % 3 === 1 ? "" : rect(x + w * (i % 2 ? 0.7 : 0.74), h + top * 0.5, 1.5, top * 0.5 + 2.2),
    ),
    { fill: facade(light, RIVER.timber, 0.12) },
  );
  for (const colour of group(({ wall }) => wall)) {
    add(
      `walls${colour}`,
      each(
        row.filter(({ wall }) => wall === colour),
        ({ x, w, h, top, long }) =>
          long ? rect(x, 0, w, h) : poly([x, 0], [x, h], [x + w / 2, h + top], [x + w, h], [x + w, 0]),
      ),
      { fill: facade(light, colour) },
    );
  }
  // Each floor juts out a little over the one below.
  add(
    "floors",
    each(row, ({ x, w, h, timber }) =>
      Array.from({ length: Math.floor((h - 1.4) / FLOOR) }, (_, k) =>
        k % 2 || timber ? line([x + 0.2, h - k * FLOOR], [x + w - 0.2, h - k * FLOOR]) : "",
      ).join(""),
    ),
    { stroke: light.shade, width: 0.4 * s, opacity: 0.35 },
  );
  add(
    "timber",
    each(
      row.filter(({ timber }) => timber),
      ({ x, w, h, top }) => {
        const [middle, step] = [x + w / 2, w / 4];
        const posts = [0, 1, 2, 3, 4].map((k) =>
          line([x + 0.4 + k * (step - 0.2), 0], [x + 0.4 + k * (step - 0.2), h]),
        );
        return [
          ...posts,
          line([x + 0.4, h], [x + w - 0.4, h]),
          line([middle, h], [middle, h + top - 1]),
          line([x + w * 0.24, h + top * 0.48], [x + w * 0.76, h + top * 0.48]),
          line([x + step * 0.9, h], [middle, h + top * 0.48], [x + w - step * 0.9, h]),
        ].join("");
      },
    ),
    { stroke: facade(light, RIVER.timber), width: 0.65 * s },
  );
  // The side away from the sun of every house, a hand wide: it parts neighbours of one colour.
  add(
    "corners",
    each(row, ({ x, w, h }) => rect(x + w - 0.8, 0, 0.8, h)),
    { fill: light.shade, opacity: 0.16 },
  );
  add(
    "verges",
    each(gabled, ({ x, w, h, top }) => line([x - 0.8, h - 0.9], [x + w / 2, h + top + 0.5], [x + w + 0.8, h - 0.9])),
    { stroke: facade(light, roofOf(FRONT.roofs.dark, month), 0.05), width: 1.05 * s },
  );
  add(
    "dormers",
    each(
      row.filter(({ long }) => long),
      ({ x, w, h }) =>
        [0.28, 0.62]
          .map((share) =>
            poly(
              [x + w * share, h + 1],
              [x + w * share, h + 3.6],
              [x + w * share + 1.4, h + 5],
              [x + w * share + 2.8, h + 3.6],
              [x + w * share + 2.8, h + 1],
            ),
          )
          .join(""),
    ),
    { fill: facade(light, FRONT.walls.cream, 0.05) },
  );

  shapes.push(...towerShapes(frame, light, month));

  const panes = row.flatMap((house) => panesOf(house).map((pane) => ({ ...pane, house: house.i })));
  for (const colour of new Set(panes.flatMap(({ shutters }) => shutters ?? []))) {
    add(
      `shutters${colour}`,
      panes
        .filter(({ shutters }) => shutters === colour)
        .map(({ x, h, w, tall }) => rect(x - w * 0.52, h, w * 0.46, tall) + rect(x + w * 1.06, h, w * 0.46, tall))
        .join(""),
      { fill: facade(light, colour) },
    );
  }
  add("frames", panes.map(({ x, h, w, tall }) => rect(x - 0.12, h - 0.25, w + 0.24, tall + 0.5)).join(""), {
    fill: facade(light, FRONT.frame),
  });
  windows(add, rect, light, panes);

  // The gardens on the wall: hedges and a few shrubs at the houses' feet.
  const green = month >= 11 || month <= 3 ? mix(FRONT.hedge, RIVER.nearBark, 0.55) : FRONT.hedge;
  const hedge = mix(RIVER.snow, green, seasonOf(month).snow * 0.6);
  const length = (width - left) / s;
  add(
    "garden",
    Array.from({ length: Math.ceil(length / 6) }, (_, i) =>
      steady(i, 61) > 0.25
        ? cloudPath(
            left + (TOWER_WIDTH + 2 + i * 6) * s,
            frame.ground - 1.4 * s,
            (3.2 + steady(i, 62) * 1.6) * s,
            (2 + steady(i, 63) * 1.8) * s,
            7,
            i + 3,
          )
        : "",
    ).join(""),
    { fill: facade(light, hedge) },
  );
  if (light.dark) {
    const lamps = [TOWER_WIDTH + 22, TOWER_WIDTH + 66, TOWER_WIDTH + 112, TOWER_WIDTH + 158].filter(
      (x) => x < length - 6,
    );
    const [X, Y] = [(x: number) => left + x * s, (h: number) => frame.ground - h * s];
    add("lampGlow", lamps.map((x) => dot(X(x), Y(4.4), 7 * s)).join(""), { fill: RIVER.glow, opacity: 0.2 });
    add("lamps", lamps.map((x) => dot(X(x), Y(4.4), 0.95 * s)).join(""), { fill: RIVER.lamp });
  }
  return shapes;
}

type Add = (key: string, d: string, more: Omit<Shape, "key" | "d">) => void;

/** Dark panes by day; after sunset the lamp is on behind most of them. */
function windows(
  add: Add,
  rect: ReturnType<typeof chisel>["rect"],
  light: Light,
  panes: readonly (Pick<Pane, "x" | "h" | "w" | "tall"> & { house: number })[],
) {
  const lit = panes.filter((_, k) => light.dark && steady(k, 4) < light.windows);
  const unlit = panes.filter((pane) => !lit.includes(pane));
  const draw = (own: typeof panes) => own.map(({ x, h, w, tall }) => rect(x, h, w, tall)).join("");
  add("panes", draw(unlit), { fill: light.dark ? light.paint(RIVER.iron, 0.2) : light.paint(FRONT.pane, 0.06) });
  add("litPanes", draw(lit), { fill: RIVER.glow });
}

/** The yellow tower the poet lived in: round, on its stone foot, under a pointed cone of slate. */
function towerShapes(frame: SceneFrame, light: Light, month: number): readonly Shape[] {
  const { s } = frame;
  const { at, line, poly, rect } = chisel(frame);
  const wall = facade(light, FRONT.walls.tower);
  const house = facade(light, FRONT.walls.towerHouse);
  const roof = facade(light, roofOf(FRONT.roofs.brown, month), 0.06);
  const stone = facade(light, FRONT.stone);
  const [a, b] = [3.6, 18.4];
  const middle = (a + b) / 2;
  const shapes: Shape[] = [];
  const add: Add = (key, d, more) => void (d && shapes.push({ key, d, ...more }));
  add("turmHouseRoof", poly([-1.4, 20], [2, 25.4], [27, 25.4], [TOWER_WIDTH + 0.5, 20]), { fill: roof });
  add("turmHouse", rect(-0.6, 0, TOWER_WIDTH + 0.2, 20.4), { fill: house });
  add("turmHouseFoot", rect(-0.6, 0, TOWER_WIDTH + 0.2, 6), { fill: stone });
  add("turmHouseSide", rect(TOWER_WIDTH - 5.6, 0, 5.2, 20.4), { fill: light.shade, opacity: 0.12 });
  add("turm", `M${at(a, 0)}L${at(a, 27)}Q${at(middle, 25.4)} ${at(b, 27)}L${at(b, 0)}Z`, { fill: wall });
  add("turmFoot", `M${at(a, 0)}L${at(a, 7)}Q${at(middle, 5.6)} ${at(b, 7)}L${at(b, 0)}Z`, { fill: stone });
  add("turmShade", rect(b - 4.4, 0, 4.4, 26.8), { fill: light.shade, opacity: 0.16 });
  add("turmDeep", rect(b - 1.8, 0, 1.8, 26.9), { fill: light.shade, opacity: 0.2 });
  add("turmLight", rect(a + 1.1, 7, 2, 19.4), { fill: RIVER.snow, opacity: light.dark ? 0.08 : 0.28 });
  add(
    "turmCone",
    `M${at(a - 1.7, 25.8)}Q${at(middle - 2.8, 31)} ${at(middle, 46)}Q${at(middle + 2.8, 31)} ${at(b + 1.7, 25.8)}Q${at(middle, 23.8)} ${at(a - 1.7, 25.8)}Z`,
    { fill: facade(light, FRONT.slate, 0.02) },
  );
  add(
    "turmConeShade",
    `M${at(middle, 46)}Q${at(middle + 2.8, 31)} ${at(b + 1.7, 25.8)}Q${at(middle + 4, 24.6)} ${at(middle + 2.2, 24.8)}Z`,
    { fill: light.shade, opacity: 0.24 },
  );
  add("turmTip", line([middle, 45.6], [middle, 50]), { stroke: facade(light, RIVER.iron), width: 0.6 * s });
  const panes = [
    ...[9, 15.4, 20.6].flatMap((h) => [
      { x: a + 3.6, h, w: 2, tall: 3.4 },
      { x: b - 6.4, h, w: 2, tall: 3.4 },
    ]),
    ...[8.6, 15.2].flatMap((h) => [0.6, 20, 22.6, 26.3].map((x) => ({ x, h: h - 0.8, w: 1.7, tall: 3.2 }))),
    ...[20, 22.6].map((x) => ({ x, h: 1.8, w: 1.7, tall: 2.6 })),
  ].map((pane) => ({ ...pane, house: 99 }));
  add("turmFrames", panes.map(({ x, h, w, tall }) => rect(x - 0.35, h - 0.3, w + 0.7, tall + 0.6)).join(""), {
    fill: facade(light, FRONT.frame),
  });
  windows((key, d, more) => add(`turm${key}`, d, more), rect, light, panes);
  return shapes;
}
