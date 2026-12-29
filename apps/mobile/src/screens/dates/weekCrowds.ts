/**
 * What a week's column draws of a day: each block in its lane, and a slot with more at once than the column has room for as one
 * box that lists them (three groups of a course side by side were three slivers without a name).
 */
import { layoutLanes } from "@studium-autopilot/core";
import type { TimedItem } from "./dayItems";

export type ColumnPiece =
  | { kind: "one"; item: TimedItem; lane: number; lanes: number }
  | { kind: "many"; items: readonly TimedItem[]; start: number; end: number };

/** Whether a box `height` high names each of `count` things on a line of its own (`line` high), with `CROWD_GAP` between two. */
export function crowdHolds(count: number, height: number, line: number): boolean {
  return count * line + (count - 1) * CROWD_GAP <= height - 2 * CROWD_PAD;
}

export const CROWD_GAP = 2;
/** A crowd's box loses this to its frame and padding, above and below. */
export const CROWD_PAD = 4;

/** `endOf`: where an item's block ends, later than the item where that is lower than a line (`drawnEnd`). */
export function columnPieces(
  items: readonly TimedItem[],
  mostLanes: number,
  endOf: (item: TimedItem) => number = (item) => item.end,
): ColumnPiece[] {
  const lanes = layoutLanes(items.map((i) => ({ day: i.day, start: i.start, end: endOf(i), placeholder: false })));
  const pieces: ColumnPiece[] = [];
  let crowd: TimedItem[] = [];
  let end = -1;
  const close = () => {
    if (crowd.length)
      pieces.push({
        kind: "many",
        items: crowd,
        start: Math.min(...crowd.map((i) => i.start)),
        end: Math.max(...crowd.map((i) => i.end)),
      });
    crowd = [];
    end = -1;
  };
  items.forEach((item, i) => {
    const { lane = 0, lanes: of = 1 } = lanes[i] ?? {};
    if (crowd.length && item.start >= end) close();
    if (of <= mostLanes) {
      pieces.push({ kind: "one", item, lane, lanes: of });
      return;
    }
    crowd.push(item);
    end = Math.max(end, endOf(item));
  });
  close();
  return pieces;
}
