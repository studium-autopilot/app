import type { GridItem } from "@studium-autopilot/core";
import {
  boxFrame,
  drawnBox,
  frameText,
  gridBoxContent,
  moreLine,
  PARALLEL_LINE,
  parallelEntries,
  parallelFrame,
  parallelLayout,
  struckRuns,
  type BoxContent,
  type Drawn,
  type RoomStyle,
} from "../../../../ui/charts/pure";
import { linesFrom, TEXT } from "./boxLines";
import type { RoadBox } from "./roadModel";

/** How the boxes of a week say things. */
export interface BoxWords {
  nameOf: (item: GridItem) => string;
  /** The name alone, without the module's code before it (an iPhone's week). */
  named: boolean;
  style: RoomStyle;
  twins: ReadonlySet<GridItem>;
  /** The width of Heute's hours at the left, which the road doesn't have. */
  axis: number;
  /** One of the screen's own pixels, in points (`linesFrom`). */
  pixel: number;
  colours: ReadonlyMap<string, number> | undefined;
  /** The series that hang on a Variante not yet chosen: pale, as a possibility. */
  maybe: ReadonlySet<string> | undefined;
  /** Today, in the week that has it: the days before it are paler. */
  today: string | null;
}

const colourOf = (item: GridItem, { colours }: BoxWords) => colours?.get(item.moduleCode ?? "") ?? item.colour;
const nameSeries = (items: readonly GridItem[]) => items.map((item) => `${item.seriesId} ${item.date}`).join("|");
const isQuiet = (item: GridItem) => item.cancelReason === "break" || item.cancelReason === "dayOff";

function lookOf(item: GridItem, maybe: BoxWords["maybe"]): RoadBox["look"] {
  if (maybe?.has(item.seriesId)) return "maybe";
  if (item.placeholder) return "later";
  if (isQuiet(item)) return "quiet";
  if (item.exception) return "change";
  return item.kind === "lecture" ? "lecture" : "outlined";
}

/** The module's code, with the whole name beside it where both fit; none where the week shows no codes. */
const codeLine = ({ code, shortCode, head }: BoxContent, item: GridItem): string[] =>
  code ? [[shortCode ?? item.moduleCode, head].filter(Boolean).join(" ")] : [];

/** What Heute draws as one box: one tile, or for sessions that share a box a tile for each of its strips. */
export function tilesOf(drawn: Drawn, words: BoxWords): RoadBox[] {
  return drawn.kind === "many" ? stripsOf(drawn, words) : [tileOf(drawn, words)];
}

function tileOf(drawn: Drawn, words: BoxWords): RoadBox {
  const { items, top, left, width, height } = drawnBox(drawn);
  const first = items[0]!;
  const quiet = isQuiet(first);
  const content = gridBoxContent(
    first,
    words.nameOf(first),
    null,
    width,
    height,
    words.named,
    words.style,
    words.twins.has(first),
    1,
  );
  const size = content.size ?? 1;
  const frame = boxFrame(first, width, words.named, height, size);
  const set = linesFrom({
    ...{ x: frame.left + frame.padX, y: frame.padY + frame.edgeY, room: frameText(frame, width) },
    ...{ line: frame.line * size, size: TEXT * size, pixel: words.pixel },
  });
  const pale = quiet || first.placeholder;
  const struck = first.cancelReason !== null && !quiet;
  const tone = pale ? "muted" : first.exception ? "text" : "lead";
  for (const line of codeLine(content, first)) set.say(line, true, tone, struck);
  if (content.kind?.ownLine) set.say(content.kind.label, false, "muted");
  for (const line of content.name) set.say(line, true, tone, struck);
  struckRuns(content.note ?? []).forEach((parts) => {
    const line = parts.map((part) => part.text).join("");
    if (first.unofficial) set.say(line, true, "text");
    else set.say(line, !first.placeholder, pale ? "muted" : "change", !pale && parts.every((part) => part.struck));
  });
  for (const line of content.room ?? []) set.say(line, false, "room");
  return {
    ...{ x: left - words.axis, y: top, width, height, of: nameSeries(items), changed: first.exception },
    ...{ look: lookOf(first, words.maybe), colour: colourOf(first, words), lines: set.lines },
    past: words.today !== null && first.date < words.today,
  };
}

/** The gap between two strips, and the edge above and below a strip's lines. */
const APART = 1;
const EDGE = 1;

/** The strips of a shared box, each as high as its lines and an even share of what the box leaves (`ParallelBox`). */
function stripsOf(drawn: Drawn, words: BoxWords): RoadBox[] {
  const { items, top, left, width, height } = drawnBox(drawn);
  const { groups } = parallelLayout(
    parallelEntries(items, words.nameOf, words.named, words.style),
    width,
    height,
    words.style,
  );
  const { gap, inset } = parallelFrame(width);
  const first = items[0]!;
  const past = words.today !== null && first.date < words.today;
  const off = groups.length === 0 && items.every((item) => item.cancelReason !== null);
  const more = moreLine(groups, items.length, width - inset);
  const begin = () =>
    linesFrom({ x: 3 + gap, y: EDGE, room: width - inset, line: PARALLEL_LINE, size: TEXT, pixel: 0 });
  const strips = groups.map(({ members, content, details }) => {
    const own = members.map((i) => items[i]!);
    const one = own[0]!;
    const struck = own.every((item) => item.cancelReason === "cancelled");
    const plain = past || isQuiet(one) || one.placeholder || own.some((item) => item.exception);
    const set = begin();
    for (const line of [...codeLine(content, one), ...content.name])
      set.say(line, true, plain ? "text" : "lead", struck);
    for (const line of content.note ?? [])
      set.say(line, struck || !!one.unofficial, struck ? "change" : one.unofficial ? "text" : "muted");
    for (const line of [...(content.room ?? []), ...details.flat()]) set.say(line, false, "muted");
    return { own, one, lines: set.lines, high: set.y() + EDGE };
  });
  const rest = begin();
  if (more) rest.say(off ? `${items.length} fallen aus` : more.text, true, off ? "muted" : "text");
  const restHigh = more ? (strips.length > 0 ? rest.y() + EDGE : height) : 0;
  const used = strips.reduce((sum, strip) => sum + strip.high + APART, 0) + restHigh - (more ? 0 : APART);
  const share = Math.max(0, height - used) / Math.max(1, strips.length);
  let y = top;
  const tiles = strips.map(({ own, one, lines, high }): RoadBox => {
    const tile = {
      ...{ x: left - words.axis, y, width, height: high + share, of: nameSeries(own), lines, past },
      ...{ changed: own.some((item) => item.exception), look: lookOf(one, words.maybe), colour: colourOf(one, words) },
    };
    y += high + share + APART;
    return tile;
  });
  if (!more) return tiles;
  const named = new Set(groups.flatMap(({ members }) => members));
  const of = nameSeries(items.filter((_, i) => !named.has(i)));
  return [
    ...tiles,
    { ...{ x: left - words.axis, y, width, height: restHigh, of, look: "more", colour: 0 }, lines: rest.lines, past },
  ];
}
