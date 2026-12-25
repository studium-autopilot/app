/** Where the board's five days and their hours stand, with one day open and the others folded beside it. */
import type { IsoDate } from "@studium-autopilot/core";
import type { Block } from "../dayTypes";
import { entriesOf, LINE, rowOf, type Entry, type WeekDay } from "./cells";

/** At the default text size: the hours' gutter, the least an open and a folded day need, and the most a folded one takes. */
const GUTTER = 16;
const OPEN = 112;
const FOLD_LEAST = 43;
const FOLD_MOST = 60;
/** Before a folded day's text (the next column's own keeps them apart), and on both sides of the open day's. */
export const FOLD_PAD = 2;
export const OPEN_PAD = 7;
/** Over and under a row's entries, and what an entry of the open day adds as its own padding. */
export const ROW_PAD = 5;
export const ENTRY_PAD = 3;
export const ENTRY_GAP = 3;

export interface WeekLayout {
  gutter: number;
  /** Two-hour rows with something in them: 4 is 8 to 10. */
  rows: readonly number[];
  heights: readonly number[];
  columns: readonly { day: WeekDay; open: boolean; width: number; cells: readonly (readonly Entry[])[] }[];
}

export interface WeekRoom {
  width: number;
  /** How much the board's small text grows (`textScale("small", …)`). */
  scale: number;
  /** An entry of the open day on two lines: its name, then when and where. */
  dense: boolean;
  /** What the top of the board tells whole: its entry says when and which room. */
  lit: ReadonlySet<string | undefined>;
}

export const weekHeight = ({ heights }: WeekLayout) => heights.reduce((sum, height) => sum + height, 0);

/** The folded days' width, or null where the text is too large for columns: then the days stand under each other. */
export function foldedWidth(
  days: number,
  { width, scale }: Pick<WeekRoom, "width" | "scale">,
): { fold: number; gutter: number } | null {
  if (days < 2) return null;
  for (const gutter of [GUTTER * scale, 0]) {
    const fold = Math.min(FOLD_MOST * scale, (width - gutter - OPEN * scale) / (days - 1));
    if (fold >= FOLD_LEAST * scale) return { fold: Math.floor(fold), gutter: Math.ceil(gutter) };
  }
  return null;
}

export const entryHeight = ({ lines }: Entry, open: boolean) =>
  lines.reduce((sum, { kind }) => sum + LINE[kind].height, 0) + (open ? 2 * ENTRY_PAD : 0);

const cellHeight = (cell: readonly Entry[], open: boolean) =>
  cell.reduce((sum, entry) => sum + entryHeight(entry, open), 0) + Math.max(0, cell.length - 1) * ENTRY_GAP;

export function layWeek(
  days: readonly WeekDay[],
  open: IsoDate,
  room: WeekRoom,
  past: (date: IsoDate, block: Block) => boolean,
): WeekLayout | null {
  const folded = foldedWidth(days.length, room);
  if (!folded) return null;
  const { scale, dense, lit } = room;
  const { fold, gutter } = folded;
  const rows = [...new Set(days.flatMap((day) => day.blocks.map(rowOf)))].sort((a, b) => a - b);
  if (!rows.length) rows.push(4);
  const columns = days.map((day) => {
    const wide = day.date === open;
    const width = wide ? Math.floor(room.width - gutter - fold * (days.length - 1)) : fold;
    const column = {
      width: (width - (wide ? 2 * OPEN_PAD : FOLD_PAD)) / scale,
      dense,
      lit,
      past: (block: Block) => past(day.date, block),
    };
    return { day, open: wide, width, cells: rows.map((row, i) => entriesOf(day, row, i === 0, wide, column)) };
  });
  const heights = rows.map((_, i) =>
    Math.ceil(
      Math.max(...columns.map((column) => cellHeight(column.cells[i] ?? [], column.open))) * scale + 2 * ROW_PAD,
    ),
  );
  return { gutter, rows, heights, columns };
}
