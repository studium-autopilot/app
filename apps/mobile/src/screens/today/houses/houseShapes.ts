/** The week's head: a house for each day, whose sessions are the floors under its roof. */
import { mix, RIVER } from "../../../ui/tokens";
import type { Shape } from "../scene/drawing";
import { inkOn, type Light } from "../scene/light";
import { box, dot, n } from "../scene/pen";

export interface Day {
  /** Its column, in the picture's points. */
  x: number;
  width: number;
  state: "past" | "today" | "ahead";
  /** No session: a cat has the roof. */
  free: boolean;
}

export interface HousesFrame {
  width: number;
  height: number;
  /** One unit of the drawing. */
  s: number;
  /** The height of the front the day's name stands on. */
  front: number;
}

/** A front for every weekday, and the roof on it. */
const FRONTS = [
  RIVER.walls[0],
  RIVER.walls[3],
  RIVER.walls[1],
  RIVER.walls[6],
  RIVER.walls[5],
  RIVER.walls[2],
  RIVER.walls[7],
];
/** The house's width at most; a wider column has a wing beside it. */
const GABLE = 62;

export const frontOf = (index: number) => FRONTS[index % FRONTS.length] ?? RIVER.walls[0];

type P = readonly [number, number];
const poly = (...points: readonly P[]) => `M${points.map(([x, y]) => `${n(x)} ${n(y)}`).join("L")}Z`;
const line = (...points: readonly P[]) => `M${points.map(([x, y]) => `${n(x)} ${n(y)}`).join("L")}`;

/** The far hills, then the houses from left to right; `inks`: what the days' names are written in. */
export function houseShapes(
  frame: HousesFrame,
  light: Light,
  days: readonly Day[],
): { shapes: readonly Shape[]; inks: readonly string[] } {
  const { width, height, s } = frame;
  const far = light.paint(RIVER.farHill, 0.72);
  const near = light.paint(RIVER.farHill, 0.55);
  const drawn = days.map((day, i) => house(frame, light, day, i));
  return {
    shapes: [
      {
        key: "far",
        d: `M0 ${n(height)}V${n(height - 44 * s)}Q${n(width * 0.2)} ${n(height - 60 * s)} ${n(width * 0.45)} ${n(height - 46 * s)}T${n(width)} ${n(height - 56 * s)}V${n(height)}Z`,
        fill: far,
      },
      {
        key: "near",
        d: `M0 ${n(height)}V${n(height - 34 * s)}Q${n(width * 0.3)} ${n(height - 30 * s)} ${n(width * 0.55)} ${n(height - 40 * s)}T${n(width)} ${n(height - 34 * s)}V${n(height)}Z`,
        fill: near,
      },
      ...drawn.flatMap(({ shapes }) => shapes),
    ],
    inks: drawn.map(({ ink }) => ink),
  };
}

function house({ height, s, front }: HousesFrame, light: Light, day: Day, i: number): { shapes: Shape[]; ink: string } {
  const { x, width: w, state, free } = day;
  const past = state === "past";
  const today = state === "today";
  const haze = past ? 0.42 : today ? 0 : 0.1;
  const colour = (value: string, more = 0) => light.paint(value, haze + more);
  const eaves = height - front;
  const g = Math.min(w, GABLE * s);
  // In a wide column the gable stands left, right or in the middle of its wing.
  const gx = x + (w - g) * ([0.12, 0.88, 0.5, 0.2, 0.8, 0.5, 0.3][i % 7] ?? 0.5);
  const mid = gx + g / 2;
  const tall = [27, 25, 23, 29, 24, 25, 26][i % 7] ?? 26;
  const top = eaves - tall * s;
  const wall = colour(frontOf(i));
  const roof = colour(RIVER.roofs[i % RIVER.roofs.length] ?? RIVER.roofs[0]);
  const wood = colour(RIVER.timber);
  const key = (name: string) => `d${i}${name}`;
  const lit = today || (light.dark && !past && !free);
  const glass = lit ? (today || light.dark ? RIVER.glow : wall) : colour(RIVER.nearBark, 0.25);
  const shapes: Shape[] = [];
  if (w > g + 12) {
    const ridge = eaves - 15 * s;
    shapes.push(
      { key: key("wing"), d: poly([x, eaves], [x + 7 * s, ridge], [x + w - 7 * s, ridge], [x + w, eaves]), fill: roof },
      ...dormers(x, w, gx, g, s).flatMap((dx, k) => [
        { key: key(`dormer${k}`), d: box(dx - 4 * s, eaves - 10 * s, 8 * s, 8 * s), fill: wall },
        {
          key: key(`dormerRoof${k}`),
          d: poly([dx - 5.4 * s, eaves - 9.6 * s], [dx, eaves - 14.6 * s], [dx + 5.4 * s, eaves - 9.6 * s]),
          fill: wood,
        },
        { key: key(`dormerGlass${k}`), d: box(dx - 2 * s, eaves - 8 * s, 4 * s, 4.6 * s), fill: glass },
      ]),
    );
  }
  // The chimney stands behind the roof.
  const cx = gx + g * (i % 2 ? 0.24 : 0.76);
  shapes.push({
    key: key("chimney"),
    d: box(cx - 2.2 * s, top + 4 * s, 4.4 * s, 15 * s),
    fill: colour(RIVER.roofs[3]),
  });
  if (today)
    shapes.push({
      key: key("smoke"),
      d: `M${n(cx)} ${n(top + 2 * s)}q${n(-3 * s)} ${n(-3.4 * s)} 0 ${n(-6 * s)}t${n(1 * s)} ${n(-6 * s)}`,
      stroke: RIVER.cloud,
      width: 1.8 * s,
      opacity: light.dark ? 0.3 : 0.75,
      move: { kind: "steam", x: cx, y: top },
    });
  shapes.push({ key: key("front"), d: box(x, eaves - 0.5, w, front + 0.5), fill: wall }, ...gable());
  // Under the eaves a little shade, and the beam the name hangs from.
  shapes.push({ key: key("eaves"), d: box(x, eaves - 0.6 * s, w, 2 * s), fill: wood, opacity: past ? 0.55 : 0.9 });
  shapes.push(...windows());
  if (free) shapes.push(...cat());
  return { shapes, ink: today ? RIVER.inkDark : inkOn(wall) };

  /** Five roofs that take turns: a timbered gable, a stepped one, one with a hip, a steep one with its hoist, a curved one. */
  function gable(): Shape[] {
    const at = (dx: number, dy: number): P => [mid + dx * g, eaves - dy * tall * s];
    const edge = (d: string): Shape => ({ key: key("gable"), d, fill: wall });
    const tiles = (d: string): Shape => ({ key: key("tiles"), d, stroke: roof, width: 2.6 * s });
    switch (i % 5) {
      case 0:
        return [
          edge(poly(at(-0.5, 0), at(0, 1), at(0.5, 0))),
          {
            key: key("beams"),
            d:
              line(at(-0.3, 0.4), at(0.3, 0.4)) +
              line(at(0, 0.4), at(0, 0.96)) +
              line(at(-0.34, 0), at(-0.2, 0.4)) +
              line(at(0.34, 0), at(0.2, 0.4)),
            stroke: wood,
            width: 1.3 * s,
          },
          tiles(line(at(-0.53, -0.03), at(0, 1.02), at(0.53, -0.03))),
        ];
      case 1:
        return [
          edge(
            poly(
              at(-0.5, 0),
              at(-0.5, 0.3),
              at(-0.36, 0.3),
              at(-0.36, 0.56),
              at(-0.22, 0.56),
              at(-0.22, 0.8),
              at(-0.09, 0.8),
              at(-0.09, 1.04),
              at(0.09, 1.04),
              at(0.09, 0.8),
              at(0.22, 0.8),
              at(0.22, 0.56),
              at(0.36, 0.56),
              at(0.36, 0.3),
              at(0.5, 0.3),
              at(0.5, 0),
            ),
          ),
          {
            key: key("caps"),
            d: [
              [-0.5, -0.36, 0.3],
              [-0.36, -0.22, 0.56],
              [-0.22, -0.09, 0.8],
              [-0.09, 0.09, 1.04],
              [0.09, 0.22, 0.8],
              [0.22, 0.36, 0.56],
              [0.36, 0.5, 0.3],
            ]
              .map(([a = 0, b = 0, h = 0]) => line(at(a, h), at(b, h)))
              .join(""),
            stroke: roof,
            width: 1.8 * s,
          },
        ];
      case 2:
        return [
          edge(poly(at(-0.5, 0), at(-0.24, 0.62), at(0.24, 0.62), at(0.5, 0))),
          { key: key("hip"), d: poly(at(-0.28, 0.56), at(-0.1, 1), at(0.1, 1), at(0.28, 0.56)), fill: roof },
          tiles(line(at(-0.53, -0.03), at(-0.25, 0.6)) + line(at(0.53, -0.03), at(0.25, 0.6))),
        ];
      case 3:
        return [
          edge(poly(at(-0.5, 0), at(-0.42, 0.24), at(0, 1), at(0.42, 0.24), at(0.5, 0))),
          tiles(line(at(-0.52, -0.02), at(-0.43, 0.24), at(0, 1.02), at(0.43, 0.24), at(0.52, -0.02))),
          {
            key: key("hoist"),
            d: line(at(0, 0.8), at(0.13, 0.8)) + line(at(0.12, 0.8), at(0.12, 0.56)),
            stroke: wood,
            width: 1.2 * s,
          },
        ];
      default: {
        const p = (dx: number, dy: number) => at(dx, dy).map(n).join(" ");
        const curve = `M${p(-0.5, 0)}Q${p(-0.48, 0.34)} ${p(-0.34, 0.36)}Q${p(-0.34, 0.74)} ${p(-0.15, 0.76)}Q${p(-0.12, 1.02)} ${p(0, 1.02)}Q${p(0.12, 1.02)} ${p(0.15, 0.76)}Q${p(0.34, 0.74)} ${p(0.34, 0.36)}Q${p(0.48, 0.34)} ${p(0.5, 0)}`;
        return [edge(`${curve}Z`), { key: key("curve"), d: curve, stroke: roof, width: 2 * s }];
      }
    }
  }

  function windows(): Shape[] {
    const at = [-0.17, 0.17].map((dx) => mid + dx * g);
    const [ww, wh] = [5.2 * s, 6.6 * s];
    const y = eaves - 3.2 * s - wh;
    const shutter = colour(RIVER.shutters[i % 3] ?? RIVER.shutters[0]);
    // A day that is over has its shutters closed.
    if (past)
      return [
        { key: key("shut"), d: at.map((cxx) => box(cxx - ww / 2, y, ww, wh)).join(""), fill: shutter },
        { key: key("slit"), d: at.map((cxx) => line([cxx, y], [cxx, y + wh])).join(""), stroke: wall, width: 0.7 * s },
      ];
    return [
      ...(today && light.dark
        ? [
            {
              key: key("shine"),
              d: at.map((cxx) => dot(cxx, y + wh / 2, 7 * s)).join(""),
              fill: RIVER.glow,
              opacity: 0.22,
            },
          ]
        : []),
      {
        key: key("glass"),
        d: at.map((cxx) => box(cxx - ww / 2, y, ww, wh)).join(""),
        fill: glass,
        stroke: colour(RIVER.flagEdge),
        width: 0.9 * s,
      },
      {
        key: key("cross"),
        d: at
          .map(
            (cxx) => line([cxx, y], [cxx, y + wh]) + line([cxx - ww / 2, y + wh * 0.42], [cxx + ww / 2, y + wh * 0.42]),
          )
          .join(""),
        stroke: colour(RIVER.flagEdge),
        width: 0.7 * s,
      },
      {
        key: key("shutters"),
        d: at
          .map((cxx) => box(cxx - ww / 2 - 2.8 * s, y, 2 * s, wh) + box(cxx + ww / 2 + 0.8 * s, y, 2 * s, wh))
          .join(""),
        fill: shutter,
      },
    ];
  }

  /** It sleeps where nobody disturbs it. */
  function cat(): Shape[] {
    const [px, py] = [mid + g * 0.02, top - 0.2 * s];
    const p = (dx: number, dy: number) => `${n(px + dx * s)} ${n(py - dy * s)}`;
    const fur = light.dark ? mix(RIVER.iron, light.paint(RIVER.iron), 0.5) : RIVER.iron;
    return [
      {
        key: key("cat"),
        d: `M${p(-7, 0)}Q${p(-7.4, 6)} ${p(0, 6.4)}Q${p(7, 6.4)} ${p(7.4, 0)}ZM${p(-9.6, 1)}Q${p(-10.4, 5)} ${p(-9.4, 7.6)}L${p(-7.8, 6.2)}L${p(-5.6, 6.2)}L${p(-4, 7.6)}Q${p(-3, 3)} ${p(-4, 1)}Q${p(-7, -1)} ${p(-9.6, 1)}Z`,
        fill: fur,
        move: { kind: "breath", x: px, y: py },
      },
      { key: key("tail"), d: `M${p(6.6, 1)}Q${p(10.6, 0)} ${p(9.6, -5)}`, stroke: fur, width: 1.7 * s },
    ];
  }
}

/** Where the wing's dormers stand: every 40 points beside the gable. */
function dormers(x: number, w: number, gx: number, g: number, s: number): readonly number[] {
  const free = [
    [x + 6 * s, gx - 4 * s],
    [gx + g + 4 * s, x + w - 6 * s],
  ] as const;
  return free.flatMap(([from, to]) => {
    const room = to - from;
    const count = Math.floor(room / (26 * s));
    return Array.from({ length: Math.max(0, count) }, (_, k) => from + (room / count) * (k + 0.5));
  });
}
