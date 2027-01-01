/** The way up the hill: the flag at the Zielnote and the student at their grade. */
import { RIVER } from "../../../ui/tokens";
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
  month: number;
}

/** The path's depth, seen from the side. */
const DEEP = 3.6;

/** The path comes from behind the town. */
const START = -40;

/** The path and the flag; the student walks over them (`studentShapes`). */
export function walkShapes(
  frame: SceneFrame,
  light: Light,
  { here, goal, reached, month }: WalkFacts,
): readonly Shape[] {
  const snow = seasonOf(month).snow > 0.3;
  const { poly } = chisel(frame);
  const band = (to: number, deep: number) => poly(...trailBand(START, to, deep));
  return [
    // The way still to go lies there as a trodden track, the way walked as a paved one.
    {
      key: "track",
      d: band(170, DEEP),
      fill: light.paint(snow ? RIVER.quay : RIVER.quayEdge, 0.1),
      opacity: snow ? 0.45 : 0.5,
    },
    { key: "edge", d: band(here, DEEP + 1.3), fill: light.paint(RIVER.stoneDark, 0.05) },
    {
      key: "walked",
      d: band(here, DEEP),
      fill: snow ? light.paint(RIVER.stoneLight, 0.02) : light.paint(RIVER.quayEdge, 0.04),
    },
    ...(goal === null ? [] : flagShapes(frame, light, goal, reached)),
  ];
}

/** The Zielnote's cloth in its colour: beside its words it stands again, small, and says what it is. */
export const goalColour = RIVER.coats[1];

/** The flag at the Zielnote, flying away from the student. */
function flagShapes(frame: SceneFrame, light: Light, goal: number, reached: boolean): readonly Shape[] {
  const { s } = frame;
  const { X, Y, at, line } = chisel(frame);
  const h = heightAt(goal);
  const to = reached ? -1 : 1;
  const [top, low, long] = [h + 27, h + 17.5, 15];
  const p = (x: number, y: number) => at(goal + x * to, y);
  const move = { kind: "flag", x: X(goal), y: Y((top + low) / 2) } as const;
  return [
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
