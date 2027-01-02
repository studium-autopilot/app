import { G, Path } from "react-native-svg";
import { mix, RIVER } from "../../../../ui/tokens";
import { inside, type Light } from "../../scene/light";
import { box, n, steady } from "../../scene/pen";

export interface Book {
  key: string;
  /** The module's colour everywhere in the app. */
  colour: string;
  done: boolean;
}

/** What the boat carries of today's Lernen. */
export type Cargo =
  /** Something is left to learn: today's books, the next one on top. */
  | { kind: "books"; books: readonly Book[] }
  /** Only cards are due. */
  | { kind: "cards" }
  /** All of it is done: pennants in the books' colours. */
  | { kind: "pennants"; colours: readonly string[] }
  /** Nothing is planned: a boat trip. */
  | { kind: "nothing" };

/** As many books as fit under the punter's hands; the number below the picture says the whole time. */
const MOST = 5;
const TALL = 3.4;
/** Where the pennants' string is tied, before the punter and at the bow. */
const STRING = { from: -31.5, to: -3.5, h: 17.5 } as const;
const PENNANTS = 7;

/** Books and the card box take the middle passenger's seat. */
export const takesSeat = ({ kind }: Cargo) => kind === "books" || kind === "cards";

/** Today's Lernen amidships, in units from the bow at the waterline. */
export function CargoShapes({ cargo, s, light }: { cargo: Cargo; s: number; light: Light }) {
  if (cargo.kind === "books") return <Stack books={cargo.books} s={s} light={light} />;
  if (cargo.kind === "cards") return <CardBox s={s} light={light} />;
  return cargo.kind === "pennants" ? <Pennants colours={cargo.colours} s={s} light={light} /> : null;
}

/** The stack from the bottom up: the next book on top, the ones that are done below and paler. */
export function stackOf(books: readonly Book[]): readonly Book[] {
  const order = [...books.filter((book) => !book.done), ...books.filter((book) => book.done)].slice(0, MOST).reverse();
  let darker = false;
  return order.map((book, i) => {
    // Two of one module on each other: every other one a shade darker, or they read as one thick book.
    darker = order[i - 1]?.colour === book.colour && !darker;
    const cover = darker ? mix(book.colour, RIVER.shadow, 0.72) : book.colour;
    return { ...book, colour: book.done ? mix(cover, RIVER.flagEdge, 0.5) : cover };
  });
}

function Stack({ books, s, light }: { books: readonly Book[]; s: number; light: Light }) {
  return stackOf(books).map((book, i) => {
    const w = 12.6 - steady(i, 43) * 2.4;
    const x = -22.8 + steady(i, 44) * 1.2;
    const y = -3.2 - (i + 1) * TALL;
    return (
      <G key={book.key}>
        <Path d={box(x * s, y * s, w * s, 3.2 * s)} fill={inside(light, book.colour, 0.6)} />
        <Path d={box((x + w - 1.3) * s, (y + 0.6) * s, 1.3 * s, 2 * s)} fill={inside(light, RIVER.flagEdge, 0.5)} />
        <Path
          d={box((x + 1.5) * s, y * s, 0.7 * s, 3.2 * s) + box((x + 3) * s, y * s, 0.7 * s, 3.2 * s)}
          fill={RIVER.flagEdge}
          opacity={0.75}
        />
      </G>
    );
  });
}

/** An open box of index cards, a few of them pulled up. */
function CardBox({ s, light }: { s: number; light: Light }) {
  const card = (x: number, top: number, lean: number) =>
    `M${n(x * s)} ${n(-6 * s)}l${n(lean * s)} ${n((6 - top) * s)}h${n(8.4 * s)}l${n(-lean * s)} ${n((top - 6) * s)}Z`;
  const edge = { stroke: inside(light, RIVER.stoneDark, 0.3), strokeWidth: n(0.4 * s) };
  return (
    <>
      <Path d={card(-20.4, 14.6, -1.2)} fill={inside(light, RIVER.quayEdge, 0.5)} {...edge} />
      <Path d={card(-20.8, 13.4, 0.6)} fill={inside(light, RIVER.flagEdge, 0.5)} {...edge} />
      <Path
        d={`M${n(-19 * s)} ${n(-11.6 * s)}h${n(6.4 * s)}`}
        stroke={inside(light, RIVER.exam, 0.5)}
        strokeWidth={n(0.8 * s)}
      />
      <Path d={box(-22.4 * s, -9.6 * s, 11.6 * s, 6.6 * s)} fill={inside(light, RIVER.plank, 0.5)} />
      <Path d={box(-18.6 * s, -7.8 * s, 4 * s, 2.4 * s)} fill={inside(light, RIVER.flagEdge, 0.5)} />
    </>
  );
}

function Pennants({ colours, s, light }: { colours: readonly string[]; s: number; light: Light }) {
  const { from, to, h } = STRING;
  const sag = (t: number) => h - Math.sin(t * Math.PI) * 2.6;
  const at = (x: number, y: number) => `${n(x * s)} ${n(-y * s)}`;
  const spots = Array.from({ length: PENNANTS }, (_, i) => {
    const t = (i + 0.7) / (PENNANTS + 0.4);
    return { x: from + (to - from) * t, top: sag(t), i };
  });
  const wood = light.paint(RIVER.pole);
  return (
    <>
      <Path
        d={`M${at(from, 2)}L${at(from, h + 1)}M${at(to, 3)}L${at(to, h + 1)}`}
        stroke={wood}
        strokeWidth={n(0.8 * s)}
        strokeLinecap="round"
      />
      <Path
        d={`M${at(from, h)}${spots.map(({ x, top }) => `L${at(x, top)}`).join("")}L${at(to, h)}`}
        fill="none"
        stroke={light.paint(RIVER.iron)}
        strokeWidth={n(0.4 * s)}
      />
      {spots.map(({ x, top, i }) => (
        <Path
          key={i}
          d={`M${at(x - 1.6, top)}L${at(x + 1.6, top)}L${at(x, top - 4)}Z`}
          fill={inside(light, colours[i % colours.length] ?? RIVER.exam, 0.6)}
        />
      ))}
    </>
  );
}
