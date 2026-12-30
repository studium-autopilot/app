/** What lies on the desk: today's books, the cards that are due, or a cat. */
import { mix, RIVER } from "../../../ui/tokens";
import { textWidth } from "../../../ui/text";
import { chisel, type Label, type SceneFrame, type Shape } from "../scene/drawing";
import { inkOn, inside, type Light } from "../scene/light";
import { n, steady } from "../scene/pen";

export interface Book {
  key: string;
  /** The module's short name on its spine, as the timetable has it. */
  name: string;
  /** The module's colour everywhere in the app. */
  colour: string;
  done: boolean;
}

/** As many books as the window leaves room for; the words say the whole time. */
const MOST = 5;
const TALL = 11;
/** The longest book, and how far in from its ends the bands lie. */
const LONGEST = 68;
const BAND = 2.2;
/** A book's cover beside its name: the bands and a gap at both ends. */
const ENDS = 2 * (BAND + 1.2);
const NAME = 8.8;
/** A name's width at `NAME`. iOS spaces type this small wider than the 12 pt the measure is for, by 6 %. */
const nameWidth = (text: string) => textWidth(text, "semibold", NAME) * 1.06;

/** Today's books, the next on top; the ones that are done lie at the bottom, paler and with their tick. */
export function stackShapes(frame: SceneFrame, light: Light, books: readonly Book[]) {
  const { s } = frame;
  const { X, Y, rect, line } = chisel(frame);
  // The open ones lie on top, in the plan's order.
  const order = [...books.filter((book) => !book.done), ...books.filter((book) => book.done)].slice(0, MOST).reverse();
  const shapes: Shape[] = [];
  const labels: Label[] = [];
  let darker = false;
  order.forEach((book, level) => {
    const text = book.done ? `${book.name} ✓` : book.name;
    const name = nameWidth(text);
    const wide = Math.min(LONGEST, Math.max(44, name + ENDS));
    const x =
      4 + (LONGEST - wide) / 2 + (steady(level + text.length, 41) - 0.5) * Math.max(3, Math.min(5, LONGEST - wide));
    const h = level * TALL;
    // Two of one module on each other: every other one a shade darker, or they read as one thick book.
    darker = order[level - 1]?.colour === book.colour && !darker;
    const cover = darker ? mix(book.colour, RIVER.shadow, 0.82) : book.colour;
    const colour = inside(light, book.done ? mix(cover, RIVER.flagEdge, 0.5) : cover, 0.6);
    const pale = mix(RIVER.flagEdge, colour, 0.5);
    shapes.push(
      { key: `book${book.key}`, d: rect(x, h, wide, TALL - 0.7), fill: colour },
      {
        key: `bands${book.key}`,
        d:
          line([x + BAND, h], [x + BAND, h + TALL - 0.8]) +
          line([x + wide - BAND, h], [x + wide - BAND, h + TALL - 0.8]),
        stroke: pale,
        width: 0.9 * s,
        opacity: 0.8,
      },
      { key: `edge${book.key}`, d: rect(x, h, wide, 1.1), fill: light.shade, opacity: 0.25 },
    );
    labels.push({
      key: book.key,
      text,
      x: X(x + wide / 2),
      y: Y(h + TALL / 2),
      ink: inkOn(colour),
      size: NAME * Math.min(1, (wide - ENDS) / name),
    });
  });
  return { shapes, labels };
}

/** A few index cards leaning on the books; the same card stands before their line in the words. */
export function cardShapes(frame: SceneFrame, light: Light): readonly Shape[] {
  const { s } = frame;
  const { poly, line } = chisel(frame);
  const paper = inside(light, RIVER.flagEdge, 0.5);
  const card = (x: number, lean: number) => poly([x, 0], [x + lean, 15], [x + lean + 11, 15.6], [x + 11, 0.4]);
  return [
    {
      key: "cardsBehind",
      d: card(76, -2.6) + card(77.6, 0.4),
      fill: inside(light, RIVER.quayEdge, 0.4),
      stroke: inside(light, RIVER.stoneDark, 0.3),
      width: 0.5 * s,
    },
    { key: "card", d: card(74, 1.6), fill: paper, stroke: inside(light, RIVER.stoneDark, 0.3), width: 0.5 * s },
    { key: "cardHead", d: line([75.8, 11.8], [85.4, 12.2]), stroke: inside(light, RIVER.exam, 0.5), width: 0.9 * s },
    {
      key: "cardLines",
      d: [8.8, 6, 3.2].map((h) => line([75 + h * 0.1, h], [84.4 + h * 0.1, h + 0.4])).join(""),
      stroke: inside(light, RIVER.shutters[2], 0.4),
      width: 0.5 * s,
      opacity: 0.7,
    },
  ];
}

/** Nothing planned: a cat sleeps where the books would lie. */
export function catShapes(frame: SceneFrame, light: Light): readonly Shape[] {
  const { s } = frame;
  const { X, Y, at, line } = chisel(frame);
  const fur = inside(light, RIVER.nearBark, 0.4);
  const dark = inside(light, RIVER.iron, 0.4);
  // It breathes; its foot stays on the desk.
  const move = { kind: "breath", x: X(38), y: Y(0) } as const;
  const shapes: Shape[] = [
    {
      key: "catBody",
      d: `M${at(22, 0)}Q${at(19, 13)} ${at(33, 15.6)}Q${at(52, 17)} ${at(56, 6)}Q${at(57, 0)} ${at(50, 0)}Z`,
      fill: fur,
    },
    {
      key: "catHead",
      d: `M${at(17.6, 5)}Q${at(17, 11)} ${at(19, 14.4)}L${at(21.6, 12)}Q${at(24, 12.6)} ${at(26, 11.8)}L${at(29, 13.8)}Q${at(30.8, 9)} ${at(29.6, 4)}Q${at(24, -1.4)} ${at(17.6, 5)}Z`,
      fill: mix(RIVER.barkLight, fur, 0.14),
    },
    {
      key: "catFace",
      d: `M${at(20.4, 6.6)}q${n(1.2 * s)} ${n(1.4 * s)} ${n(2.4 * s)} 0M${at(25, 6.4)}q${n(1.2 * s)} ${n(1.4 * s)} ${n(2.4 * s)} 0`,
      stroke: dark,
      width: 0.8 * s,
    },
    {
      key: "catTail",
      d: `M${at(54, 4)}Q${at(60, 1.6)} ${at(48, 1.4)}T${at(30, 1.6)}`,
      stroke: mix(RIVER.barkLight, fur, 0.14),
      width: 3 * s,
    },
    {
      key: "catStripes",
      d: line([38, 15.4], [37, 11.6]) + line([42.6, 15], [42, 11]) + line([47, 13.6], [46.4, 10]),
      stroke: dark,
      width: 1 * s,
      opacity: 0.6,
    },
  ];
  return shapes.map((shape) => ({ ...shape, move }));
}
