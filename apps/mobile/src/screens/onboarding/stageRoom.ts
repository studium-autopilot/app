import { useWindowDimensions } from "react-native";
import { useLayout } from "../../ui";

/** Under this many points of height, counted at the default text size, the page is the question's alone. */
const ROOM_FOR_STAGE = 480;

/** Whether the first start's stage has room for its pieces beside the question: not on a phone on its side, nor at the largest sizes. */
export function useStageRoom(): boolean {
  const { largeText } = useLayout();
  const { height, fontScale } = useWindowDimensions();
  return !largeText && height / Math.max(1, fontScale) >= ROOM_FOR_STAGE;
}
