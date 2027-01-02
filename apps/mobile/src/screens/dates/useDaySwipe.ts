import { useMemo, useRef } from "react";
import { PanResponder, type GestureResponderHandlers } from "react-native";

const STARTS = 14;
const TURNS = 48;

/** A sideways swipe over the day turns to the next or the one before; a drag up or down stays the page's. */
export function useDaySwipe(onStep: (by: -1 | 1) => void): GestureResponderHandlers {
  const step = useRef(onStep);
  step.current = onStep;
  return useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, { dx, dy }) => Math.abs(dx) > STARTS && Math.abs(dx) > 2 * Math.abs(dy),
        onPanResponderTerminationRequest: () => false,
        onPanResponderRelease: (_, { dx }) => {
          if (Math.abs(dx) >= TURNS) step.current(dx < 0 ? 1 : -1);
        },
      }).panHandlers,
    [],
  );
}
