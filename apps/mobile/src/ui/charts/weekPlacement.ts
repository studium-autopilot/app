import type { GridItem, WeekGrid } from "@studium-autopilot/core";
import { textWidth, UNSEEN } from "../text/textWidth";
import { TYPE } from "../tokens/theme";

/** Below this width a box can't show its code at all. */
export const TINY = 24;
/** How far a box stands in from its day column's left edge; today's column, drawn behind, rounds round it (`enclosing`). */
export const BOX_INSET = 1.5;

/**
 * Side-by-side boxes narrower than this at the default text size are merged into one (`ParallelBox`): a code like "SQ100" needs
 * about 38 pt next to the coloured edge; in two lanes of a phone's day column it shrank to 8 pt. It grows with the boxes' text.
 */
const CODE_WIDTH = 38;

/**
 * A later course's strip narrower than this shares one box with the session it lies beside: its start, "ab 13.01." at the size
 * the boxes draw it (`textScale` times 12 pt) within its frame, didn't fit an iPad's strip of 40–52 pt but shrank or was cut
 * (review 17.11.).
 */
const laterWidth = (textScale: number) => Math.ceil(textWidth("ab 13.01.") * UNSEEN * textScale) + 2 * 2 + 2;

/**
 * An hour's height at the text size: `base` (38 pt on an iPhone, 44 on an iPad) following the boxes' text both ways (`textScale`,
 * at most 1.6; 32 pt at ×0.82, where the text needs less room), so a box holds as many lines as at the default size. Kept at
 * the base, an iPhone's hour of 38 pt held one line of 25.6 at the largest sizes where it holds two of 16, and its 45 minutes
 * not even that one.
 */
export function hourAtSize(base: number, textScale: number): number {
  return Math.ceil(base * textScale);
}

/** Width of the hour axis left of Monday. */
const AXIS = 34;
/** The hour gutter where boxes carry names (an iPhone): two digits, nothing more, so the five columns get its width. */
const NAMED_AXIS = 20;
/** A tabular figure of the axis's 12 pt labels, with a little to spare (the system font's figures are about 0.6 em). */
const FIGURE = 0.62 * TYPE.small;

/**
 * The hour axis: its `width` left of Monday and the `label` width its numbers stand right-aligned in, a few points short of the
 * grid. The labels are bare hours ("8", "10") on one line; the gutter widens with the text size until the latest hour fits. At
 * a larger text size an iPhone's 20 pt broke "08" into a "0" over an "8" (Philip, 13.11.: "Looks weird"). `lastHour`: the
 * latest hour labelled; `textScale`: the labels' growth with Dynamic Type.
 */
export function hourAxis(lastHour: number, names: boolean, textScale: number): { width: number; label: number } {
  const gap = names ? 4 : 6;
  const width = Math.max(names ? NAMED_AXIS : AXIS, Math.ceil(String(lastHour).length * FIGURE * textScale) + gap);
  return { width, label: width - gap };
}

/** Where an hour's number begins when it is set on a `line` points high: its middle on the hour's grid line at `lineY`. */
export function hourLabelTop(lineY: number, line: number): number {
  return lineY - line / 2;
}

export interface Placed {
  item: GridItem;
  top: number;
  left: number;
  width: number;
  height: number;
}

export type Drawn = { kind: "one"; box: Placed } | { kind: "many"; boxes: Placed[] };

/** The grid's hours from `startMinute` on, each its height in points (all alike: `evenScale`, `crowdedScale`, `filledScale`). */
export interface HourScale {
  startMinute: number;
  hours: readonly number[];
}

/** Every hour of the grid `hourHeight` points tall. */
export function evenScale(grid: Pick<WeekGrid, "startMinute" | "endMinute">, hourHeight: number): HourScale {
  return {
    startMinute: grid.startMinute,
    hours: Array.from({ length: Math.max(1, Math.ceil((grid.endMinute - grid.startMinute) / 60)) }, () => hourHeight),
  };
}

/** Where a time of day lies on the scale, in points from the grid's first hour. */
export function scaleY(scale: HourScale, minute: number): number {
  let y = 0;
  let index = 0;
  let at = scale.startMinute;
  while (index < scale.hours.length - 1 && at + 60 <= minute) {
    y += scale.hours[index] ?? 0;
    at += 60;
    index++;
  }
  return y + ((minute - at) / 60) * (scale.hours[index] ?? 0);
}

/** The grid's whole height. */
export function scaleHeight(scale: HourScale): number {
  return scale.hours.reduce((sum, h) => sum + h, 0);
}

/**
 * The height a drawn box asks of the hours it spans: `must`, what it can't do without (each module's name whole, Philip 16.11.:
 * every box names its module, no legend); `want`, all it has to say (each session's room in a shared box), which the scale grows
 * for only as far as `roomGrowth` lets it.
 */
export interface BoxNeed {
  must: number;
  want: number;
}

/**
 * The most the hours grow for rooms where the page lets them (`crowdedScale`'s `roomGrowth`): a third. On an iPhone the Thursday
 * box of three modules grew 10–12 by 80 % for their rooms, and the boxes beside it stood half empty (review 17.11.).
 */
export const ROOM_GROWTH = 4 / 3;

/** The most the scale grows for names: half an hour's height again. */
const MOST_GROWTH = 1.5;

/**
 * One scale for the whole grid, every hour alike, as calendars keep one time scale: hours of 44, 53 and 50 pt side by side read
 * as a misdrawn grid (review 17.11.). Every hour is as tall as the neediest box of an hour or more asks per hour (`needed`: what
 * its sessions ask at its width), until every module's name stands whole (Philip, 16.11.: every box names its module, no
 * legend), at most by half (`MOST_GROWTH`); for rooms by `roomGrowth` at most, rather than not at all where they ask more
 * (Thursday's three rooms on an iPad). An iPhone passes 1: there rooms never grow the hours: on one scale they grow all nine,
 * and for one room ("HS 9") the first screen's week would end an hour earlier.
 *
 * A box shorter than an hour, or one that would need more than half again, grows nothing: it names its module in the shorter
 * forms that fit, else by its first words (`nameHead`). One 45-minute tutorial whose name took two lines made every hour of an
 * iPhone's week 54 pt instead of 38, the grid 540 pt instead of 380 (review 17.11.); grown alone, its hours stood taller than
 * the others, which no calendar does.
 *
 * `hourHeight` is the hour at the text size (`hourAtSize`), and `textScale` the size the boxes draw their text at, which the
 * boxes' placement grows with (`place`); `needed` measures at that size too (`boxNeed`).
 */
export function crowdedScale(
  grid: WeekGrid,
  columnWidth: number,
  hourHeight: number,
  axis: number,
  needed: (items: readonly GridItem[], width: number) => BoxNeed,
  roomGrowth: number = ROOM_GROWTH,
  textScale = 1,
): HourScale {
  const most = demands(grid, columnWidth, axis, needed, textScale)
    .filter(({ minutes, must }) => minutes >= 60 && must <= hourHeight * MOST_GROWTH)
    .reduce((hour, { must, want }) => Math.max(hour, must, Math.min(want, hourHeight * roomGrowth)), hourHeight);
  return evenScale(grid, Math.ceil(Math.min(most, hourHeight * MOST_GROWTH)));
}

/**
 * The scale of a grid that fills `room` points (Heute in iPad landscape, the week down to the page's end): every hour its share, at least
 * `minHour`, and no more for any box: grown for six long titles in one shared box, the week ran 706 pt past its card (review
 * 17.11.). A box that needs more names what fits (`nameHead`; a shared box as many modules as fit and "+n").
 */
export function filledScale(
  grid: Pick<WeekGrid, "startMinute" | "endMinute">,
  room: number,
  minHour: number,
): HourScale {
  const count = Math.max(1, Math.ceil((grid.endMinute - grid.startMinute) / 60));
  return evenScale(grid, Math.max(minHour, Math.floor(room / count)));
}

/** What a drawn box asks per hour of the hours it spans (`BoxNeed`, each hour its share), and how long it is. */
interface Demand {
  minutes: number;
  must: number;
  want: number;
}

/** Each drawn box's demand; the widths don't depend on the hours' heights, so it holds for any scale. */
function demands(
  grid: WeekGrid,
  columnWidth: number,
  axis: number,
  needed: (items: readonly GridItem[], width: number) => BoxNeed,
  textScale: number,
): Demand[] {
  return place(grid, columnWidth, evenScale(grid, 40), axis, textScale).map((drawn) => {
    const { items, width } = drawnBox(drawn);
    // The box is drawn 2 pt shorter than its span; each hour it touches carries its share.
    const { must, want } = needed(items, width);
    const minutes = Math.max(...items.map((item) => item.blockEnd)) - Math.min(...items.map((item) => item.blockStart));
    return { minutes, must: ((must + 2) * 60) / minutes, want: ((want + 2) * 60) / minutes };
  });
}

/** A drawn box's sessions and the rectangle it takes: a shared box spans the strips it merges. */
export function drawnBox(drawn: Drawn): {
  items: GridItem[];
  top: number;
  left: number;
  width: number;
  height: number;
} {
  const boxes = drawn.kind === "many" ? drawn.boxes : [drawn.box];
  const top = Math.min(...boxes.map((b) => b.top));
  const left = Math.min(...boxes.map((b) => b.left));
  const right = Math.max(...boxes.map((b) => b.left + b.width));
  const bottom = Math.max(...boxes.map((b) => b.top + b.height));
  return { items: boxes.map((b) => b.item), top, left, width: right - left, height: bottom - top };
}

/**
 * Two sessions overlap in the same day column. A course whose first session comes later (`aside`) and is too narrow for its start
 * (`laterWidth`) shares one box with the sessions it lies beside ("S100 Mathe / Übung · HS 9" over "S100 Mathe / ab 13.01."): on
 * an iPhone it was an empty dashed strip of about 20 pt (review o1), on an iPad a strip whose start shrank (review 17.11.).
 */
function overlaps(a: Placed, b: Placed): boolean {
  return a.item.column === b.item.column && a.item.blockStart < b.item.blockEnd && b.item.blockStart < a.item.blockEnd;
}

/**
 * Where each box goes. Side-by-side boxes are merged into one box per overlapping run when each would be too narrow for its code,
 * or when three or more run at once: strips that show only a code hide kind and room, a merged box lists them line by line.
 * `textScale`: the size the boxes draw their text at over 12 pt, which those widths grow with.
 */
export function place(
  grid: WeekGrid,
  columnWidth: number,
  hourHeight: number | HourScale,
  axis: number = AXIS,
  textScale = 1,
): Drawn[] {
  const scale = typeof hourHeight === "number" ? evenScale(grid, hourHeight) : hourHeight;
  const placed: Placed[] = grid.items.map((item) => {
    const laneWidth = (columnWidth - 3) / item.lanes;
    const aside = item.aside ? columnWidth * 0.28 : 0;
    const room = item.leaveRoom ? columnWidth * 0.3 : 0;
    const boxWidth = item.aside ? aside : laneWidth - room / item.lanes - 1;
    const left =
      axis +
      item.column * columnWidth +
      BOX_INSET +
      (item.aside ? columnWidth - aside - 3 : item.lane * (laneWidth - room / item.lanes));
    const top = scaleY(scale, item.blockStart) + 5;
    const height = Math.max(18, scaleY(scale, item.blockEnd) - scaleY(scale, item.blockStart) - 2);
    return { item, top, left, width: Math.max(14, boxWidth), height };
  });
  const drawn: Drawn[] = [];
  const strips = placed.filter((p) => p.item.aside && p.width < laterWidth(textScale));
  const crowded = placed.filter(
    (p) =>
      strips.includes(p) ||
      (!p.item.aside &&
        ((p.item.lanes > 1 && (p.width < CODE_WIDTH * textScale || p.item.lanes >= 3)) ||
          strips.some((strip) => overlaps(strip, p)))),
  );
  for (const p of placed) if (!crowded.includes(p)) drawn.push({ kind: "one", box: p });
  const sorted = [...crowded].sort((a, b) => a.item.column - b.item.column || a.item.blockStart - b.item.blockStart);
  let run: Placed[] = [];
  let runEnd = -1;
  const flush = () => {
    if (run.length === 1) drawn.push({ kind: "one", box: run[0]! });
    else if (run.length) drawn.push({ kind: "many", boxes: run });
    run = [];
  };
  for (const p of sorted) {
    if (run.length && (p.item.column !== run[0]!.item.column || p.item.blockStart >= runEnd)) flush();
    if (!run.length) runEnd = p.item.blockEnd;
    run.push(p);
    runEnd = Math.max(runEnd, p.item.blockEnd);
  }
  flush();
  return drawn;
}
