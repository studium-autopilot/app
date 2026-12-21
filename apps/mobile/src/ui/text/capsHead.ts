import { textWidth } from "./textWidth";
import { SPACE, TYPE } from "../tokens/theme";

/** `Txt`'s caps track their letters 0.7 pt apart at 11 pt; the tracking grows with the text. */
const CAPS_TRACKING = 0.7 / TYPE.caps;

export interface CapsHeadInput {
  /** The caps label as written ("Semesterverlauf", "3 Karten für heute"); it is drawn in capitals. */
  label: string;
  /** The `meta` line beside it ("Woche 7 / 16 · noch 75 Tage", "14 Karten · 7 gelernt"). */
  meta: string;
  /** The inner width both share, in points. */
  room: number;
  /** Both texts' sizes in points as drawn (Dynamic Type included). */
  labelSize: number;
  metaSize: number;
}

/**
 * Whether a card's caps label and a `meta` line keep one line side by side, or the line goes under the label: Heute's semester
 * strip (`SemesterStripCard`) and a deck's head (`deckHead`). Side by side at the accessibility sizes, the strip's line took its
 * whole width and the label, squeezed into what was left, broke into pieces of one or two letters ("SE / M / ES / TE / R-",
 * simulator AX3 and AX5, 23.11.): each keeps whole words only where both fit on one line with the gap between them.
 */
export function capsHeadBeside(input: CapsHeadInput): boolean {
  const label =
    textWidth(input.label.toUpperCase(), "semibold", input.labelSize) +
    input.label.length * CAPS_TRACKING * input.labelSize;
  return label + SPACE.l + textWidth(input.meta, "regular", input.metaSize) <= input.room;
}
