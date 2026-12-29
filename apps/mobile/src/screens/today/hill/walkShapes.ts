/**
 * The scale on the hill: a signpost at either end, a stone at every grade between, the flag at the
 * Zielnote and the student at their grade.
 */
import { contrast, mix, RIVER } from "../../../ui/tokens";
import { chisel, type SceneFrame, type Shape } from "../scene/drawing";
import type { Light } from "../scene/light";
import { dot } from "../scene/pen";
import { seasonOf } from "./landShapes";
import { heightAt, trailBand } from "./trail";

export interface WalkFacts {
  /** Where the student stands (`placeOf`, or the `GATE` before the first grade). */
  here: number;
  /** The Zielnote's place; null without one. */
  goal: number | null;
  /** The Zielnote is reached. */
  reached: boolean;
  /** The scale's grades; the first and the last have a signpost with their number. */
  signs: readonly { place: number; text: string }[];
  month: number;
}

/** A word in the picture, around its middle. */
export interface Label {
  key: string;
  text: string;
  x: number;
  y: number;
  ink: string;
}

/** The path's depth, seen from the side. */
const DEEP = 3.6;

/** The path, its signs and the flag; the student walks over them (`studentShapes`). */
export function walkShapes(
  frame: SceneFrame,
  light: Light,
  facts: WalkFacts,
): { shapes: readonly Shape[]; labels: readonly Label[] } {
  const { here, goal, reached, signs, month } = facts;
  const snow = seasonOf(month).snow > 0.3;
  const { poly } = chisel(frame);
  const start = -frame.left / frame.s - 2;
  const sand = light.paint(RIVER.quayEdge, 0.04);
  const drawn = [signShapes(frame, light, signs), ...(goal === null ? [] : [flagShapes(frame, light, goal, reached)])];
  return {
    shapes: [
      // The way still to go lies there as a trodden track, the way walked as a paved one.
      {
        key: "track",
        d: poly(...trailBand(start, 170, DEEP)),
        fill: light.paint(snow ? RIVER.quay : RIVER.quayEdge, 0.1),
        opacity: snow ? 0.45 : 0.5,
      },
      { key: "edge", d: poly(...trailBand(start, here, DEEP + 1.3)), fill: light.paint(RIVER.stoneDark, 0.05) },
      {
        key: "walked",
        d: poly(...trailBand(start, here, DEEP)),
        fill: snow ? light.paint(RIVER.stoneLight, 0.02) : sand,
      },
      ...drawn.flatMap(({ shapes }) => shapes),
    ],
    labels: drawn.flatMap(({ labels }) => labels),
  };
}

/** The ink that reads on a ground. */
const inkOn = (ground: string) =>
  contrast(RIVER.inkDark, ground) >= contrast(RIVER.inkLight, ground) ? RIVER.inkDark : RIVER.inkLight;

/** A board at either end of the scale, lit by its own lamp in the dark; the grades between are milestones at the path. */
function signShapes(frame: SceneFrame, light: Light, signs: WalkFacts["signs"]) {
  const { s } = frame;
  const { X, Y, line, rect } = chisel(frame);
  const ends = signs.filter((_, i) => i === 0 || i === signs.length - 1);
  const spots = ends.map(({ place }) => ({ x: place, h: heightAt(place) - 6 }));
  const between = signs.slice(1, -1).map(({ place }) => ({ x: place, h: heightAt(place) - 7.4 }));
  const board = light.dark ? mix(RIVER.lamp, light.paint(RIVER.lamp), 0.6) : light.paint(RIVER.flagEdge, 0.06);
  const wood = light.paint(RIVER.hullLight, 0.12);
  const [wide, tall] = [17, 10.4];
  const shapes: Shape[] = [
    {
      key: "stones",
      d: between.map(({ x, h }) => rect(x - 1.5, h, 3, 4.6)).join(""),
      fill: light.paint(RIVER.flagEdge, 0.08),
      stroke: light.paint(RIVER.stoneDark, 0.2),
      width: 0.5 * s,
    },
    {
      key: "signPosts",
      d: spots.map(({ x, h }) => line([x, h], [x, h - tall - 4])).join(""),
      stroke: wood,
      width: 1.4 * s,
    },
    {
      key: "signs",
      d: spots.map(({ x, h }) => rect(x - wide / 2, h - tall, wide, tall)).join(""),
      fill: board,
      stroke: wood,
      width: 0.7 * s,
    },
  ];
  const labels = ends.map(({ place, text }): Label => ({
    key: `sign${text}`,
    text,
    x: X(place),
    y: Y(heightAt(place) - 6 - tall / 2),
    ink: inkOn(board),
  }));
  return { shapes, labels };
}

/** The Zielnote's cloth in its colour: beside the words it stands again, small, and says what it is. */
export const goalColour = RIVER.coats[1];

/** The flag at the Zielnote, flying away from the student. */
function flagShapes(frame: SceneFrame, light: Light, goal: number, reached: boolean) {
  const { s } = frame;
  const { X, Y, at, line } = chisel(frame);
  const h = heightAt(goal);
  const to = reached ? -1 : 1;
  const [top, low, long] = [h + 27, h + 17.5, 15];
  const p = (x: number, y: number) => at(goal + x * to, y);
  const move = { kind: "flag", x: X(goal), y: Y((top + low) / 2) } as const;
  const shapes: Shape[] = [
    {
      key: "goalPole",
      d: line([goal, h], [goal, top + 1.5]),
      stroke: light.dark ? RIVER.ironNight : light.paint(RIVER.iron),
      width: 1.2 * s,
    },
    {
      key: "goalCloth",
      d: `M${p(0, top)}Q${p(long * 0.3, top + 1.4)} ${p(long * 0.55, top)}T${p(long, top)}L${p(long, low)}Q${p(long * 0.8, low - 1.2)} ${p(long * 0.55, low)}T${p(0, low)}Z`,
      fill: light.dark ? light.paint(goalColour, 0.02) : goalColour,
      stroke: RIVER.flagEdge,
      width: 0.8 * s,
      move,
    },
  ];
  return { shapes, labels: [] as readonly Label[] };
}

/** The student with rucksack and stick; at the Zielnote or past it they throw up their arms. */
export function studentShapes(
  frame: SceneFrame,
  light: Light,
  place: number,
  month: number,
  reached: boolean,
): readonly Shape[] {
  const { s } = frame;
  const { X, Y, at, line } = chisel(frame);
  const k = 1.12;
  const px = (x: number) => place + x * k;
  const ph = (h: number) => heightAt(place) + h * k;
  const p = (x: number, h: number) => at(px(x), ph(h));
  const cold = seasonOf(month).snow > 0 || month === 11 || month === 3;
  const coat = light.paint(RIVER.coats[0]);
  const skin = light.paint(RIVER.skin[1]);
  return [
    {
      key: "shadow",
      d: `M${p(-4, 0)}Q${p(0, 1.1)} ${p(4, 0)}Q${p(0, -1.1)} ${p(-4, 0)}Z`,
      fill: RIVER.shadow,
      opacity: 0.22,
    },
    {
      key: "legs",
      d: line([px(0), ph(6)], [px(-1.7), ph(0.3)]) + line([px(0.2), ph(6)], [px(1.9), ph(0.3)]),
      stroke: light.paint(RIVER.trousers),
      width: 1.6 * k * s,
    },
    {
      key: "pack",
      d: `M${p(-1.4, 6.4)}L${p(-4.3, 6.8)}Q${p(-4.8, 11.4)} ${p(-1.4, 11.6)}Z`,
      fill: light.paint(RIVER.coats[2]),
    },
    {
      key: "coat",
      d: `M${p(-2.1, 5.2)}L${p(-1.9, 10)}Q${p(-1.4, 12)} ${p(0.3, 12)}Q${p(1.9, 11.8)} ${p(2, 9.6)}L${p(2.3, 5.2)}Z`,
      fill: coat,
    },
    ...(reached
      ? [
          {
            key: "arms",
            d: line([px(-1.2), ph(10.8)], [px(-4.2), ph(16)]) + line([px(1.4), ph(10.8)], [px(4.8), ph(16)]),
            stroke: coat,
            width: 1.5 * k * s,
          },
        ]
      : [
          {
            key: "stick",
            d: line([px(3.6), ph(8)], [px(4.6), ph(0.2)]),
            stroke: light.paint(RIVER.pole),
            width: 0.8 * k * s,
          },
          { key: "arms", d: line([px(0.6), ph(10.6)], [px(3.4), ph(7)]), stroke: coat, width: 1.5 * k * s },
        ]),
    { key: "head", d: dot(X(px(0.5)), Y(ph(14.1)), 2.2 * k * s), fill: skin },
    cold
      ? {
          key: "cap",
          d: `M${p(-1.9, 14.4)}Q${p(-1.4, 17.4)} ${p(0.5, 17.2)}T${p(2.8, 14.6)}Z`,
          fill: light.paint(RIVER.blanket),
        }
      : {
          key: "hair",
          d: `M${p(-1.9, 13)}Q${p(-1.9, 16.8)} ${p(0.6, 16.6)}T${p(2.5, 14.9)}Q${p(0.4, 15.4)} ${p(-0.5, 13.6)}Z`,
          fill: light.paint(RIVER.hull),
        },
  ];
}
