import { useWindowDimensions } from "react-native";
import { useLayout } from "../../ui";

/** Under this many points of height, counted at the default text size, the page is the question's alone. */
const ROOM_FOR_STAGE = 480;

/** From this height on an iPad's stage leaves the question its room, and from this one also over the keyboard. */
const ROOM_FOR_TABLET = 740;
const ROOM_OVER_KEYBOARD = 1000;
/** From this height on Heute's greeting stays in sight over the keyboard while the student types their name. */
const ROOM_FOR_GREETING = 780;

/**
 * What the stage over the question shows in a window `height` points high, counted at the default text size: an iPad's plan with
 * the step's piece beside it, a phone's one piece (also in a low iPad window), and over the keyboard only the greeting that
 * follows the typing, or nothing.
 */
export function stageSize(height: number, regular: boolean, typing: boolean): "tablet" | "phone" | "greeting" | "none" {
  const tablet = regular && height >= ROOM_FOR_TABLET;
  if (typing && !(tablet && height >= ROOM_OVER_KEYBOARD)) return height >= ROOM_FOR_GREETING ? "greeting" : "none";
  return tablet ? "tablet" : "phone";
}

/** Whether the first start's stage has room for its pieces beside the question: not on a phone on its side, nor at the largest sizes. */
export function useStageRoom(): boolean {
  const { largeText } = useLayout();
  const { height, fontScale } = useWindowDimensions();
  return !largeText && height / Math.max(1, fontScale) >= ROOM_FOR_STAGE;
}
