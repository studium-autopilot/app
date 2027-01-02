/**
 * A quarter of an hour is lower than a line of text, so a block is at least one line tall. It then reaches into the minutes after
 * its end: what is drawn beside or under it counts with the end it is drawn to (`drawnEnd`).
 */
import { textLine } from "../../ui";

/** A block's frame, above and below its line. */
const FRAME = 1;
/** Between two blocks one after the other. */
const APART = 2;

export const leastBlock = (fontScale: number): number => Math.ceil(textLine("label", fontScale)) + 2 * FRAME;

/** The minute a block's lower edge stands at, on an axis with `perMinute` points a minute. */
export function drawnEnd(item: { start: number; end: number }, perMinute: number, fontScale: number): number {
  return Math.max(item.end, item.start + (leastBlock(fontScale) + APART) / perMinute);
}
