import { textWidth } from "./textWidth";
import { SPACE, TYPE } from "../tokens/theme";

/**
 * The width of a block or column sized for the label text in it (a date block, a module's code), `base` points at the default
 * text size: it grows with Dynamic Type as its text does (labels stop at 1.6×) and never gets narrower than at the default. A
 * fixed 44 pt broke "18.11." into "18.1" over "1." and "B180" into "B18" over "0" at the largest normal size (Mac, 17.11.).
 */
export function grownWidth(base: number, fontScale: number): number {
  return Math.ceil(base * Math.min(LABEL_MAX, Math.max(1, fontScale)));
}

/** How far the label sizes grow (`Txt`'s `MAX_SCALE`). */
const LABEL_MAX = 1.6;

/**
 * Whether a row's state ("WS 2025/26", "Auf meinem iPhone") stands on its title's line, both in body text at `fontScale`, in
 * `room` points (the line less the row's symbol and chevron); else it goes under the title, as iOS Settings does at large text
 * sizes. Beside a title that doesn't fit, the state wrapped into a narrow column at the right ("WS" over "2025/26", 17.11.). The
 * title is measured at its weight (600, as every row's title), the state at regular. `cap`: how far the row's body text grows,
 * `Txt`'s 2× by default; SwiftUI's text (`MenuRow`) has no cap and reaches 53 pt at the largest size.
 */
export function stateBeside(title: string, state: string, room: number, fontScale: number, cap = BODY_MAX): boolean {
  const size = TYPE.body * Math.min(cap, fontScale);
  return textWidth(title, "semibold", size) + SPACE.s + textWidth(state, "regular", size) <= room;
}

/** How far body text grows (`Txt`'s default limit). */
const BODY_MAX = 2;
