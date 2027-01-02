import { useEffect, useRef, useState, type ReactNode } from "react";
import { Animated } from "react-native";
import { useReduceMotion } from "../../ui";

const ARRIVES_MS = 200;
const SLIDES = 28;
const GROWS = 0.03;

/**
 * Shows what a tap or swipe changed: the next day comes from the right, the day before from the left; a closer zoom grows into
 * place and a wider one shrinks. `id` names what is shown and `towards` where it comes from. In place with Reduce Motion.
 */
export function Arrive({
  id,
  towards,
  how,
  children,
}: {
  id: string;
  towards: number;
  how: "slide" | "zoom";
  children: ReactNode;
}) {
  const reduce = useReduceMotion();
  const [progress] = useState(() => new Animated.Value(1));
  const shown = useRef(id);
  const from = Math.sign(towards);
  useEffect(() => {
    if (shown.current === id) return;
    shown.current = id;
    if (reduce) return;
    progress.setValue(0);
    Animated.timing(progress, { toValue: 1, duration: ARRIVES_MS, useNativeDriver: true }).start();
  }, [id, progress, reduce]);
  const move =
    how === "slide"
      ? { translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [from * SLIDES, 0] }) }
      : { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [1 + from * GROWS, 1] }) };
  return (
    <Animated.View
      style={{ opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [0.25, 1] }), transform: [move] }}
    >
      {children}
    </Animated.View>
  );
}
