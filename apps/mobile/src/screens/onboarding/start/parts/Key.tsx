import * as Haptics from "expo-haptics";
import { useMemo, type ReactNode } from "react";
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { Txt, useTheme } from "../../../../ui";
import { mix, RADIUS, ROAD } from "../../../../ui/tokens";
import { worldInk } from "../world/ink";

/** How high a key stands over the ground. */
export const RISE = 5;
export const KEY = 56;
const ROUND = RADIUS.key;

/** The colours of the road's keys, for the controls that are made of the same stuff. */
export function useKeyInk() {
  const theme = useTheme();
  return useMemo(() => {
    const { key, shadow } = worldInk(theme);
    return { ...key, shadow, night: theme.scheme === "dark" };
  }, [theme]);
}

export type KeyTone = "plain" | "today";

/** The body of a key: its side, and on it the top that gives way by `down`. */
export function KeyBody({
  tone,
  round = ROUND,
  rise = RISE,
  style,
  children,
}: {
  tone: KeyTone;
  round?: number;
  rise?: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const ink = useKeyInk();
  const { top, side, rim } = ink[tone];
  return (
    <View
      style={[
        { borderRadius: round, backgroundColor: side, paddingBottom: rise, boxShadow: `1px 5px 10px ${ink.shadow}` },
        styles.curve,
        style,
      ]}
    >
      <View style={[{ borderRadius: round, backgroundColor: top, borderColor: rim }, styles.top, styles.curve]}>
        {children}
      </View>
    </View>
  );
}

export interface KeyProps {
  label: string;
  onPress: () => void;
  /** Not to be pressed yet: it lies there unlit, and lights up as soon as it can be. */
  disabled?: boolean;
  tone?: KeyTone;
  height?: number;
  round?: number;
  /** A choice among others: it says so, and the chosen one stays down. */
  chosen?: boolean;
  role?: "button" | "radio" | "tab";
  children?: ReactNode;
  small?: boolean;
}

/** A key of the road as a control: the finger pushes it down, and it comes back. */
export function Key({
  label,
  onPress,
  disabled,
  tone = "today",
  height = KEY,
  round = ROUND,
  chosen,
  role = "button",
  small,
}: KeyProps) {
  const ink = useKeyInk();
  const { colors } = useTheme();
  const down = useSharedValue(0);
  const blue = useSharedValue(0);
  const lit = chosen ?? (tone === "today" && !disabled);
  blue.value = withTiming(lit ? 1 : 0, { duration: 180 });
  // Not yet to be pressed it is still seen to be the button, not one more empty field.
  const unlit = useMemo(() => {
    if (tone !== "today") return ink.plain;
    const pale = (of: "top" | "side" | "rim", share: number) => mix(ink.today[of], ink.plain[of], share);
    return { top: pale("top", 0.2), side: pale("side", 0.4), rim: pale("rim", 0.3) };
  }, [ink, tone]);
  const waits = ink.night ? mix(ROAD.light, ink.today.top, 0.55) : ink.today.top;
  const rise = small ? 3.5 : RISE;
  const rest = chosen ? rise * 0.5 : 0;
  const face = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(blue.value, [0, 1], [unlit.top, ink.today.top]),
    borderColor: interpolateColor(blue.value, [0, 1], [unlit.rim, ink.today.rim]),
    transform: [{ translateY: Math.max(rest, down.value * (rise - 1)) }],
  }));
  const under = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(blue.value, [0, 1], [unlit.side, ink.today.side]),
  }));
  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => {
        down.value = withTiming(1, { duration: 60 });
        void Haptics.impactAsync(small ? Haptics.ImpactFeedbackStyle.Light : Haptics.ImpactFeedbackStyle.Medium);
      }}
      onPressOut={() => (down.value = withSpring(0, { mass: 0.6, stiffness: 420, damping: 17 }))}
      disabled={disabled}
      hitSlop={small ? 5 : 0}
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityState={{
        disabled: Boolean(disabled),
        ...(role === "button" ? {} : role === "tab" ? { selected: chosen } : { checked: chosen }),
      }}
    >
      <Animated.View
        style={[
          {
            minHeight: height + rise,
            borderRadius: round,
            paddingBottom: rise,
            boxShadow: `1px ${small ? 3 : 6}px ${small ? 7 : 12}px ${ink.shadow}`,
          },
          styles.curve,
          under,
        ]}
      >
        <Animated.View
          style={[
            { minHeight: height, borderRadius: round, paddingHorizontal: small ? 13 : 24 },
            styles.top,
            styles.middle,
            styles.curve,
            face,
          ]}
        >
          <Txt
            variant={small ? "meta" : "rowTitle"}
            weight="semibold"
            hyphens={false}
            style={[
              styles.label,
              { color: lit ? ROAD.light : disabled ? (tone === "today" ? waits : colors.faint) : colors.text },
            ]}
          >
            {label}
          </Txt>
        </Animated.View>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // The rim: only the near edge catches the light.
  top: { borderBottomWidth: 1 },
  middle: { alignItems: "center", justifyContent: "center" },
  curve: { borderCurve: "continuous" },
  label: { textAlign: "center" },
});
