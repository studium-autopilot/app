/** The desk at the window: today's books, the cards that are due, and the student at work or done for the day. */
import { RIVER } from "../../../ui/tokens";
import { chisel, type Label, type SceneFrame, type Shape } from "../scene/drawing";
import { inside, type Light } from "../scene/light";
import { dot, n, steady } from "../scene/pen";
import { cardShapes, catShapes, stackShapes, type Book } from "./pileShapes";
import { armShapes, openBookShapes, studentShapes } from "./readerShapes";

/** The desk's length up to the curtain, and the height of the picture over and under its top. */
const SPAN = 166;
const RISE = 100;
const FRONT = 15;
const LARGEST = 1.3;
/** The words' height at the top left, their width, and what stands on the desk at most (five books, the lamp). */
const WORDS = { width: 160, height: 82 };
const THINGS = 58;

export interface DeskFrame extends SceneFrame {
  /** The desk stands under the words, not beside them: a card too narrow for both. */
  under: boolean;
}

/** Heights count from the desk's top. */
export function deskFrame(width: number, height: number): DeskFrame {
  const beside = Math.min(height / (RISE + FRONT), width / (SPAN + WORDS.width));
  const below = Math.min((height - WORDS.height) / (THINGS + FRONT), width / (SPAN + 6));
  const s = Math.max(0.2, Math.min(Math.max(beside, below), LARGEST));
  return { width, height, s, ground: height - FRONT * s, left: width - SPAN * s, under: below > beside };
}

/** Where the sun or the moon stands and where the cloud: behind the glass, clear of the words. */
export function deskSky({ s, ground, left, under }: DeskFrame) {
  return under
    ? { orb: { x: left + 134 * s, y: 32 }, cloud: { x: left + 112 * s, y: 66 }, words: 215 }
    : { orb: { x: left + 26 * s, y: ground - 83 * s }, cloud: { x: left + 74 * s, y: ground - 86 * s }, words: 170 };
}

export interface DeskFacts {
  /** Today's rows, the next one first. */
  books: readonly Book[];
  /** Cards are due: they lie beside the books. */
  cards: boolean;
  /** Nothing is planned: the cat has the desk. */
  idle: boolean;
  /** Something is left to do: the student works; else they sit back with their tea. */
  working: boolean;
}

export function deskShapes(
  frame: DeskFrame,
  light: Light,
  facts: DeskFacts,
): { shapes: readonly Shape[]; labels: readonly Label[] } {
  const { books, cards, idle, working } = facts;
  const stack = stackShapes(frame, light, books);
  return {
    shapes: [
      ...windowShapes(frame, light),
      ...lampShapes(frame, light),
      ...studentShapes(frame, light, working),
      ...tableShapes(frame, light),
      ...stack.shapes,
      ...(idle ? catShapes(frame, light) : []),
      ...(cards ? cardShapes(frame, light) : []),
      ...(working ? openBookShapes(frame, light) : []),
      ...armShapes(frame, light, working),
    ],
    labels: stack.labels,
  };
}

/** The window's bars, its sill, and the curtain at the right. */
function windowShapes(frame: DeskFrame, light: Light): readonly Shape[] {
  const { s, width, ground, under } = frame;
  const { line, rect, at } = chisel(frame);
  const top = ground / s + 2;
  const wood = inside(light, RIVER.quayEdge, 0.25);
  const folds = [155.5, 159, 162.5];
  const cloth = inside(light, RIVER.blanket, 0.3);
  return [
    ...(under
      ? [{ key: "transom", d: `M0 ${n(WORDS.height - 2 * s)}H${n(width)}V${n(WORDS.height)}H0Z`, fill: wood }]
      : [
          { key: "bar", d: rect(-6, 0, 3, top), fill: wood },
          { key: "transom", d: rect(-4, 72, 158, 2), fill: wood },
        ]),
    { key: "sill", d: `M0 ${n(ground - 2.6 * s)}H${n(width)}V${n(ground)}H0Z`, fill: wood },
    {
      key: "curtain",
      d: `M${at(151, top)}Q${at(153.5, 40)} ${at(149.6, 20)}Q${at(150, 8)} ${at(151.6, -2)}L${at(170, -2)}L${at(170, top)}Z`,
      fill: cloth,
    },
    {
      key: "folds",
      d: folds.map((x) => line([x, top], [x - 0.6, 24], [x + 0.8, 0])).join(""),
      stroke: light.shade,
      width: 1.1 * s,
      opacity: 0.28,
    },
    { key: "rail", d: `M0 0H${n(width)}V${n(2.4 * s)}H0Z`, fill: wood },
  ];
}

function tableShapes({ width, height, ground, s }: SceneFrame, light: Light): readonly Shape[] {
  const band = (from: number, to: number) => `M0 ${n(ground + from * s)}H${n(width)}V${n(ground + to * s)}H0Z`;
  const grain = Array.from({ length: Math.ceil(width / (34 * s)) }, (_, i) => {
    const x = (i * 34 + steady(i, 31) * 16) * s;
    const y = ground + (6 + steady(i, 32) * 6) * s;
    return `M${n(x)} ${n(y)}h${n((9 + steady(i, 33) * 14) * s)}`;
  });
  return [
    { key: "front", d: `M0 ${n(ground)}H${n(width)}V${n(height)}H0Z`, fill: inside(light, RIVER.hullLight, 0.3) },
    { key: "top", d: band(0, 2.8), fill: inside(light, RIVER.plank, 0.35) },
    { key: "grain", d: grain.join(""), stroke: inside(light, RIVER.hull, 0.3), width: 0.6 * s, opacity: 0.45 },
  ];
}

function lampShapes(frame: SceneFrame, light: Light): readonly Shape[] {
  const { s } = frame;
  const { X, Y, line, poly, at } = chisel(frame);
  const metal = inside(light, RIVER.coats[1], 0.4);
  return [
    ...(light.dark
      ? [
          { key: "beam", d: poly([104.6, 38], [92, 0], [131, 0], [115, 40.6]), fill: RIVER.glow, opacity: 0.2 },
          { key: "halo", d: dot(X(110), Y(38), 13 * s), fill: RIVER.glow, opacity: 0.16 },
        ]
      : []),
    { key: "lampArm", d: line([95, 0], [92.6, 26], [106.6, 46]), stroke: metal, width: 1.6 * s },
    { key: "lampFoot", d: `M${at(89, 0)}Q${at(95, 5)} ${at(101, 0)}Z`, fill: metal },
    { key: "lampJoint", d: dot(X(92.6), Y(26), 1.7 * s), fill: metal },
    ...(light.dark ? [{ key: "bulb", d: dot(X(110.4), Y(38.6), 3 * s), fill: RIVER.lamp }] : []),
    {
      key: "shade",
      d: `M${at(103, 38.4)}Q${at(102, 47)} ${at(108.4, 48.6)}Q${at(114.6, 49)} ${at(116.4, 41.4)}Z`,
      fill: metal,
    },
  ];
}
