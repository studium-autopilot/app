import { useEffect } from "react";
import { Pressable, StyleSheet } from "react-native";
import Animated, {
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { displayLineHeight, PRESSED_OPACITY, Txt, useTheme } from "../../../../ui";
import type { From } from "../ground/scene";
import { splitName } from "../model/programmeName";
import { SIDE } from "../parts/place";
import { FADES, hiddenUnless, LEAVE } from "../parts/Show";

/** The other names have gone by then (`part`), in ms: the chosen one flies over empty keys. */
const HUSH = 80;

/** The tapped name itself on its way up: it starts as large as it stood on its key. */
export function FlownTitle({
  large,
  on,
  still,
  from,
  top,
  title,
  onPress,
}: {
  /** The size it comes to rest in. */
  large: number;
  on: boolean;
  still: boolean;
  from: From | null;
  top: number;
  title: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const flown = from !== null;
  const way = useSharedValue(1);
  const clear = useSharedValue(0);
  useEffect(() => {
    if (!on) {
      clear.value = withSpring(0, { mass: 0.5, stiffness: 300, damping: 30 });
      return;
    }
    way.value = 0;
    if (flown) {
      clear.value = 1;
      way.value = still ? 1 : withDelay(HUSH, withSpring(1, { mass: 1, stiffness: 120, damping: 19 }));
      return;
    }
    // The university names it: it comes as every word does, once what stood there has gone.
    clear.value = 0;
    clear.value = withDelay(still ? 0 : LEAVE, withTiming(1, { duration: 220, ...FADES }));
    way.value = still ? 1 : withDelay(LEAVE, withSpring(1, { mass: 1, stiffness: 120, damping: 19 }));
  }, [on, still, title, flown, way, clear]);
  const size = from ? from.size / large : 1;
  const dx = from ? from.x - SIDE : 0;
  // The first line's baseline stands this far under the title's top.
  const dy = from ? from.base - top - displayLineHeight(large) * 0.74 * size : 14;
  const style = useAnimatedStyle(() => ({
    opacity: clear.value,
    transform: [
      { translateX: interpolate(way.value, [0, 1], [dx, 0]) },
      { translateY: interpolate(way.value, [0, 1], [dy, 0]) },
      { scale: interpolate(way.value, [0, 1], [size, 1]) },
    ],
  }));
  const { name, degree } = splitName(title);
  return (
    <Animated.View style={[styles.flown, style]} pointerEvents={on ? "auto" : "none"} {...hiddenUnless(on)}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${title}, ändern`}
        style={({ pressed }) => (pressed ? styles.pressed : null)}
      >
        {title ? (
          <Txt variant="display" hyphens={false} style={{ fontSize: large, lineHeight: displayLineHeight(large) }}>
            {name}
            {degree ? (
              <Txt variant="meta" weight="medium" style={{ color: colors.faint }}>{`\u00a0\u00a0${degree}`}</Txt>
            ) : null}
          </Txt>
        ) : null}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  flown: { transformOrigin: "left top" },
  pressed: { opacity: PRESSED_OPACITY },
});
