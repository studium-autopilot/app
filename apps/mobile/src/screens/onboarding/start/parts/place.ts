import { displayLineHeight, TYPE } from "../../../../ui";
import { KEY, RISE } from "./Key";
import { sized, type Frame } from "../world/shots";

/** Where the words begin on every page. */
export const SIDE = 24;
const EDGE = 16;
/** The smallest iPhone, or a larger one with its display zoomed: titles stay on one line there. */
export const NARROW = 350;
/** An iPhone SE or mini: "Mit der Uni verbinden" is a word too long for one line there at the full size. */
const SLIM = 390;
/** A page's title stands under the way back. */
export const headTop = (frame: Pick<Frame, "top">): number => frame.top + 50;
export const titleSize = (frame: Pick<Frame, "wide" | "width">): number =>
  frame.width < NARROW ? 26 : frame.width < SLIM ? 29 : sized(TYPE.display, frame);
export const titleLine = (frame: Pick<Frame, "wide" | "width">): number => displayLineHeight(titleSize(frame)) + 6;
/** What stands under a title grows with it on an iPad. */
export const underTitle = (frame: Pick<Frame, "wide">) => (frame.wide ? { fontSize: 21, lineHeight: 29 } : undefined);
export const FIELD = 48;
/** Where the programmes begin under their title and the field that searches them. */
export const namesTop = (frame: Pick<Frame, "top" | "wide" | "width">): number =>
  headTop(frame) + titleLine(frame) + FIELD + 34;

/** The width of what the thumb presses, and where it begins: the screen's on a phone, in the middle of an iPad. */
export function barPlace(frame: Pick<Frame, "width" | "bottom">): { left: number; width: number; bottom: number } {
  const width = Math.min(frame.width - 2 * EDGE, 440);
  return { left: (frame.width - width) / 2, width, bottom: Math.max(frame.bottom, 16) };
}

/** Over the page's button, where what belongs to it begins. */
export const overBar = (frame: Pick<Frame, "width" | "bottom">): number => barPlace(frame).bottom + KEY + RISE + 12;
