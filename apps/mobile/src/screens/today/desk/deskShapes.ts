/** Lernen on the Neckar wall: today's books, the cards that are due, and the student at work or done for the day. */
import { RIVER } from "../../../ui/tokens";
import { chisel, type SceneFrame, type Shape } from "../scene/drawing";
import { inside, type Light } from "../scene/light";
import { dot } from "../scene/pen";
import { cardShapes, catShapes, stackShapes, type Book } from "./pileShapes";
import { armShapes, openBookShapes, studentShapes } from "./readerShapes";

export interface DeskFacts {
  /** Today's rows, the next one first. */
  books: readonly Book[];
  /** Cards are due: they lie beside the books. */
  cards: boolean;
  /** Nothing is planned: the cat has the wall. */
  idle: boolean;
  /** Something is left to do: the student works; else they sit back with their tea. */
  working: boolean;
}

/** In the dark their lamp burns. */
export function deskShapes(frame: SceneFrame, light: Light, facts: DeskFacts): readonly Shape[] {
  const { books, cards, idle, working } = facts;
  return [
    ...(light.dark ? lampShapes(frame, light) : []),
    ...studentShapes(frame, light, working),
    ...stackShapes(frame, light, books),
    ...(idle ? catShapes(frame, light) : []),
    ...(cards ? cardShapes(frame, light) : []),
    ...(working ? openBookShapes(frame, light) : []),
    ...armShapes(frame, light, working),
  ];
}

function lampShapes(frame: SceneFrame, light: Light): readonly Shape[] {
  const { s } = frame;
  const { X, Y, line, poly, at } = chisel(frame);
  const metal = inside(light, RIVER.coats[1], 0.4);
  return [
    { key: "beam", d: poly([104.6, 38], [92, 0], [131, 0], [115, 40.6]), fill: RIVER.glow, opacity: 0.2 },
    { key: "halo", d: dot(X(110), Y(38), 13 * s), fill: RIVER.glow, opacity: 0.16 },
    { key: "lampArm", d: line([95, 0], [92.6, 26], [106.6, 46]), stroke: metal, width: 1.6 * s },
    { key: "lampFoot", d: `M${at(89, 0)}Q${at(95, 5)} ${at(101, 0)}Z`, fill: metal },
    { key: "lampJoint", d: dot(X(92.6), Y(26), 1.7 * s), fill: metal },
    { key: "bulb", d: dot(X(110.4), Y(38.6), 3 * s), fill: RIVER.lamp },
    {
      key: "shade",
      d: `M${at(103, 38.4)}Q${at(102, 47)} ${at(108.4, 48.6)}Q${at(114.6, 49)} ${at(116.4, 41.4)}Z`,
      fill: metal,
    },
  ];
}
