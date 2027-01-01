/** What lies beside the student: today's books, the cards that are due, or a cat. */
import { mix, RIVER } from "../../../ui/tokens";
import { chisel, type SceneFrame, type Shape } from "../scene/drawing";
import { inside, type Light } from "../scene/light";
import { n, steady } from "../scene/pen";

export interface Book {
  key: string;
  /** The module's colour everywhere in the app. */
  colour: string;
  done: boolean;
}

/** As many books as stand under the castle; the number below says the whole time. */
const MOST = 5;
const TALL = 11;
/** The longest book, and how far in from its ends the bands lie. */
const LONGEST = 68;
const BAND = 3;

/** Today's books, the next on top; the ones that are done lie at the bottom, paler and with their tick. */
export function stackShapes(frame: SceneFrame, light: Light, books: readonly Book[]): readonly Shape[] {
  const { s } = frame;
  const { rect, line } = chisel(frame);
  // The open ones lie on top, in the plan's order.
  const order = [...books.filter((book) => !book.done), ...books.filter((book) => book.done)].slice(0, MOST).reverse();
  let darker = false;
  return order.flatMap((book, level) => {
    const wide = LONGEST - Math.round(steady(level, 43) * 22);
    const x = 4 + (LONGEST - wide) * steady(level, 41);
    const h = level * TALL;
    // Two of one module on each other: every other one a shade darker, or they read as one thick book.
    darker = order[level - 1]?.colour === book.colour && !darker;
    const cover = darker ? mix(book.colour, RIVER.shadow, 0.82) : book.colour;
    const colour = inside(light, book.done ? mix(cover, RIVER.flagEdge, 0.5) : cover, 0.6);
    const band = (at: number) => line([at, h], [at, h + TALL - 0.8]);
    const middle = x + wide / 2;
    return [
      { key: `book${book.key}`, d: rect(x, h, wide, TALL - 0.7), fill: colour },
      {
        key: `bands${book.key}`,
        d: band(x + BAND) + band(x + wide - BAND),
        stroke: mix(RIVER.flagEdge, colour, 0.5),
        width: 0.9 * s,
        opacity: 0.8,
      },
      { key: `edge${book.key}`, d: rect(x, h, wide, 1.1), fill: light.shade, opacity: 0.25 },
      ...(book.done
        ? [
            {
              key: `tick${book.key}`,
              d: line([middle - 3.4, h + 5.4], [middle - 0.8, h + 2.8], [middle + 4, h + 8.4]),
              stroke: RIVER.iron,
              width: 1.7 * s,
            },
          ]
        : []),
    ];
  });
}

/** A few index cards leaning on the books. */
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
  // It breathes; its foot stays on the wall.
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
