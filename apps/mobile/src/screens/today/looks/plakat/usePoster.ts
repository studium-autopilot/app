import { useWindowDimensions } from "react-native";
import { SPACE, textScale, useLayout } from "../../../../ui";

/** The poster's measures on this phone: its text's room and how far each kind of text has grown. */
export interface Poster {
  /** From the screen's edge to the text, in the field and under it. */
  side: number;
  /** The text's room. */
  width: number;
  /** A phone without room for everything at full size: the number and the gaps give way, not the facts. */
  short: boolean;
  /** Text too large for a drawing: what it says stands in rows. */
  large: boolean;
  /** How much the serif, the 13 pt and the 12 pt text have grown. */
  serif: number;
  meta: number;
  small: number;
}

const SHORT = 740;
const NARROW = 350;
/** The first accessibility size is 1.65, the largest ordinary one 1.35. */
const LARGE = 1.5;

export function usePoster(): Poster {
  const { width } = useLayout();
  const { height, fontScale } = useWindowDimensions();
  const side = width < NARROW ? SPACE.m : SPACE.l;
  return {
    side,
    width: width - 2 * side,
    short: height < SHORT,
    large: fontScale > LARGE,
    serif: textScale("display", fontScale),
    meta: textScale("meta", fontScale),
    small: textScale("small", fontScale),
  };
}
