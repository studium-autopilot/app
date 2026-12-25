import type { IsoDate } from "@studium-autopilot/core";
import { useEffect, useState } from "react";
import { Animated, Easing } from "react-native";
import { useReduceMotion } from "../../../../ui";

const UNFOLD_MS = 240;

/** The open day of the week shown, and the one it was, with the way between them (0 to 1); another drawn day opens itself. */
export function useUnfold(drawn: IsoDate) {
  const reduce = useReduceMotion();
  const [state, setState] = useState(() => ({ drawn, open: drawn, from: drawn, way: new Animated.Value(1) }));
  const now = state.drawn === drawn ? state : { drawn, open: drawn, from: drawn, way: state.way };
  const { way, open, from } = now;
  useEffect(() => {
    if (from === open) return;
    // Widths and heights are layout, which the native driver can't move.
    Animated.timing(way, {
      toValue: 1,
      duration: UNFOLD_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [way, open, from]);
  const unfold = (date: IsoDate) => {
    if (date === open) return;
    // A value of its own per step: the old one stays at its end until the new widths are drawn.
    setState({ drawn, open: date, from: reduce ? date : open, way: new Animated.Value(reduce ? 1 : 0) });
  };
  return { open, from, way, unfold };
}
