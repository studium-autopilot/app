import * as Haptics from "expo-haptics";
import type { SFSymbol } from "expo-symbols";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Animated, PanResponder, Platform, StyleSheet, View, type HostInstance, type ViewStyle } from "react-native";
import { Icon } from "../primitives/Icon";
import { Txt } from "../primitives/Text";
import { ICON } from "../tokens/iconSize";
import { SPACE } from "../tokens/theme";
import { useReduceMotion } from "../tokens/useReduceMotion";
import { useTheme } from "../tokens/useTheme";
import { opensSwipe, swipeOutcome, type SwipeSide } from "./swipe";

export interface SwipeAction {
  label: string;
  icon: SFSymbol;
  destructive?: boolean;
  /** The row leaves the list with it: it slides out the way it was going instead of back. */
  leaves?: boolean;
  onSwipe: () => void;
}

export interface SwipeRowProps {
  /** What a swipe to the right does, shown at the row's left; none where absent. */
  right?: SwipeAction;
  /** What a swipe to the left does, shown at the row's right. */
  left?: SwipeAction;
  children: ReactNode;
}

const SETTLE_MS = 180;
/** A mouse drawn across the row would mark its text. */
const UNMARKED = Platform.OS === "web" ? ({ userSelect: "none" } as ViewStyle) : null;

/**
 * A list row with an action behind each side, as Mail has it: the row follows the finger, the action's colour fills in once
 * letting go would run it (with a tick in the finger), and a shorter pull springs back. Everything a swipe does also stands in
 * the row's menu, for those who can't or don't swipe. Drawn with React Native's own responder, so it needs no native module.
 */
export function SwipeRow({ right, left, children }: SwipeRowProps) {
  const { colors } = useTheme();
  const still = useReduceMotion();
  const [x] = useState(() => new Animated.Value(0));
  const [side, setSide] = useState<SwipeSide | null>(null);
  const [armed, setArmed] = useState(false);
  const width = useRef(0);
  // The responder is made once and reads what the row is now.
  const now = { right, left, still };
  const latest = useRef(now);
  latest.current = now;
  const state = useRef({ side: null as SwipeSide | null, armed: false });
  const row = useRef<HostInstance | null>(null);
  const swiped = useRef(false);

  // In a browser (the Windows app) a swipe with the mouse ends in a click on the row, which would open what was just swiped.
  useEffect(() => {
    if (Platform.OS !== "web") return undefined;
    const node = row.current as unknown as HTMLElement | null;
    const swallow = (event: Event) => {
      if (!swiped.current) return;
      event.stopPropagation();
      event.preventDefault();
    };
    node?.addEventListener("click", swallow, true);
    return () => node?.removeEventListener("click", swallow, true);
  }, []);

  const [responder] = useState(() => {
    const show = (nextSide: SwipeSide | null, nextArmed: boolean) => {
      if (state.current.side !== nextSide) setSide(nextSide);
      if (state.current.armed !== nextArmed) {
        setArmed(nextArmed);
        if (nextArmed) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }
      state.current = { side: nextSide, armed: nextArmed };
    };
    const settle = (to: number, then?: () => void) =>
      Animated.timing(x, {
        toValue: to,
        duration: latest.current.still ? 0 : SETTLE_MS,
        useNativeDriver: false,
      }).start(() => {
        then?.();
        show(null, false);
      });
    const has = () => ({ right: latest.current.right !== undefined, left: latest.current.left !== undefined });
    return PanResponder.create({
      // Every touch starts as a tap.
      onStartShouldSetPanResponderCapture: () => (swiped.current = false),
      onMoveShouldSetPanResponder: (_, { dx, dy }) => opensSwipe(dx, dy, has()),
      // Once the row follows the finger, the list must not scroll away under it.
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        swiped.current = true;
      },
      onPanResponderMove: (_, { dx }) => {
        const outcome = swipeOutcome(dx, width.current, has());
        x.setValue(outcome.x);
        show(outcome.side, outcome.armed);
      },
      onPanResponderRelease: (_, { dx }) => {
        const outcome = swipeOutcome(dx, width.current, has());
        const action = outcome.armed && outcome.side ? latest.current[outcome.side] : undefined;
        if (!action) return settle(0);
        if (!action.leaves) {
          action.onSwipe();
          return settle(0);
        }
        settle(outcome.side === "right" ? width.current : -width.current, () => {
          action.onSwipe();
          // A row that comes back (the server refused, "Rückgängig") must stand in its place.
          x.setValue(0);
        });
      },
      onPanResponderTerminate: () => settle(0),
    });
  });

  const action = side === "right" ? right : side === "left" ? left : undefined;
  const fill = action?.destructive ? colors.bad : colors.accent;
  const ink = armed ? (action?.destructive ? colors.bg : colors.onAccent) : colors.muted;
  return (
    <View
      ref={row}
      style={UNMARKED}
      onLayout={(event) => (width.current = event.nativeEvent.layout.width)}
      {...responder.panHandlers}
    >
      {action ? (
        <View
          style={[
            styles.behind,
            side === "left" ? styles.end : null,
            { backgroundColor: armed ? fill : colors.surface2 },
          ]}
          // The row's menu says it.
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          aria-hidden
        >
          <Icon name={action.icon} size={ICON.row} color={ink} />
          <Txt variant="label" style={{ color: ink }}>
            {action.label}
          </Txt>
        </View>
      ) : null}
      <Animated.View style={{ backgroundColor: action ? colors.card : undefined, transform: [{ translateX: x }] }}>
        {children}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  behind: {
    ...StyleSheet.absoluteFill,
    flexDirection: "row",
    alignItems: "center",
    gap: SPACE.s,
    paddingHorizontal: SPACE.l,
  },
  end: { flexDirection: "row-reverse" },
});
