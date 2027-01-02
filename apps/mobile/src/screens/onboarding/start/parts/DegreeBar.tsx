import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle, withSpring } from "react-native-reanimated";
import { concentric, Txt } from "../../../../ui";
import { RADIUS, ROAD } from "../../../../ui/tokens";
import { KEY, KeyBody, useKeyInk } from "./Key";

const INSET = 5;

interface Place {
  x: number;
  width: number;
}

/** Bachelor, Master, Lehramt, Nebenfach: where the thumb is, on the same spot as every page's button. */
export function DegreeBar({
  labels,
  at,
  onChange,
}: {
  labels: readonly string[];
  at: number;
  onChange: (at: number) => void;
}) {
  const { today } = useKeyInk();
  const [places, setPlaces] = useState<Readonly<Record<number, Place>>>({});
  const here = places[at];
  const chosen = useAnimatedStyle(() => {
    const spring = { mass: 0.8, stiffness: 260, damping: 24 };
    return here
      ? { opacity: 1, width: withSpring(here.width, spring), transform: [{ translateX: withSpring(here.x, spring) }] }
      : { opacity: 0, width: 0, transform: [{ translateX: 0 }] };
  }, [here]);
  return (
    <KeyBody tone="plain" style={styles.key}>
      <View accessibilityRole="tablist" style={styles.bar}>
        <Animated.View style={[styles.chosen, { backgroundColor: today.top }, chosen]} />
        {labels.map((label, i) => (
          <Pressable
            key={label}
            onPress={() => onChange(i)}
            onLayout={({ nativeEvent: { layout } }) =>
              setPlaces((now) => ({ ...now, [i]: { x: layout.x, width: layout.width } }))
            }
            accessibilityRole="tab"
            accessibilityState={{ selected: i === at }}
            style={styles.tab}
          >
            <Txt
              variant="meta"
              weight="semibold"
              tone={i === at ? "text" : "muted"}
              fit={0.6}
              style={i === at ? styles.on : null}
            >
              {label}
            </Txt>
          </Pressable>
        ))}
      </View>
    </KeyBody>
  );
}

const styles = StyleSheet.create({
  key: { width: "100%", maxWidth: 460 },
  bar: { flexDirection: "row", height: KEY - 6, padding: INSET },
  on: { color: ROAD.light },
  chosen: {
    position: "absolute",
    left: 0,
    top: INSET,
    bottom: INSET,
    borderRadius: concentric(RADIUS.key, INSET, RADIUS.mark),
  },
  tab: {
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 0,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 10,
  },
});
