import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from "react-native-reanimated";

/** A fade is what Reduce Motion asks for in place of a way: Reanimated would otherwise cut it too. */
export const FADES = { reduceMotion: ReduceMotion.Never } as const;

/** What leaves is gone this fast; what comes waits for it. */
export const LEAVE = 150;
const APART = 55;
/** What is made in advance waits until the page before it has come: both in one step would hold up the tap that asked for that one. */
const AHEAD = 900;

/** A page made before it is shown: no screen reader reads it, and on Windows the Tab key passes it by (`inert`, which phones don't know). */
export const hiddenUnless = (on: boolean) => ({ "aria-hidden": !on, inert: !on });

/** While the ground is on its way into Heute nothing is taken down: iOS clearing away text fields would stop it in mid-air. */
export const Linger = createContext(false);

export interface ShowProps {
  on: boolean;
  /** Its turn among what comes with it. */
  order?: number;
  /** Milliseconds before the first one comes. */
  after?: number;
  still: boolean;
  /** Made before it is shown, while nothing moves: making it later would take frames from what does. */
  early?: boolean;
  /** It stands there with the page itself: nothing a student needs first waits for a movement. */
  atOnce?: boolean;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}

/** Words of a page: they come one after the other out of the haze below, and leave together. */
export function Show({
  on,
  order = 0,
  after = LEAVE,
  still,
  early = false,
  atOnce = false,
  style,
  children,
}: ShowProps) {
  const [there, setThere] = useState(on || early);
  if (on && !there) setThere(true);
  const waits = early && !there;
  useEffect(() => {
    if (!waits) return;
    const id = setTimeout(() => setThere(true), AHEAD);
    return () => clearTimeout(id);
  }, [waits]);
  const keep = useRef(early);
  useEffect(() => {
    keep.current = early;
  }, [early]);
  const linger = useContext(Linger);
  const shown = useSharedValue(atOnce && on ? 1 : 0);
  const from = useSharedValue(1);
  useEffect(() => {
    if (on) {
      from.value = 1;
      shown.value = still
        ? withTiming(1, { duration: 240, ...FADES })
        : withDelay(after + order * APART, withSpring(1, { mass: 1, stiffness: 120, damping: 19 }));
      return;
    }
    from.value = -0.5;
    shown.value = withTiming(0, { duration: LEAVE, easing: Easing.out(Easing.quad), ...FADES });
    if (linger) return;
    const id = setTimeout(() => !keep.current && setThere(false), LEAVE + 30);
    return () => clearTimeout(id);
  }, [on, order, after, still, linger, shown, from]);
  const moving = useAnimatedStyle(() => ({
    opacity: Math.min(1, shown.value * 1.15),
    transform: [{ translateY: still ? 0 : (1 - shown.value) * 22 * from.value }],
  }));
  if (!there) return null;
  return (
    <Animated.View style={[style, moving]} pointerEvents={on ? "box-none" : "none"} {...hiddenUnless(on)}>
      {children}
    </Animated.View>
  );
}
