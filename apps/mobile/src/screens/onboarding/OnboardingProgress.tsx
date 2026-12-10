import { useEffect, useRef } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";
import { RADIUS, SPACE } from "../../ui/theme";
import { useReduceMotion } from "../../ui/useReduceMotion";
import { useTheme } from "../../ui/useTheme";

/** A segment's thickness: a line that reads as a bar at arm's length, thin enough to stay under the step's title. */
const HEIGHT = 4;
/** How long a segment takes to fill after Weiter: long enough to see which one filled. */
const FILL_MS = 320;

/**
 * "2 von 6" as a bar of equal segments, one per decision: the steps done and the one on screen filled in `accentText`, the rest
 * on a track. The segment of the step just reached fills from its left edge, so Weiter shows what it did; going back empties
 * it the same way. Under Reduce Motion the segments change at once. VoiceOver hears "Schritt 2 von 6".
 */
export function OnboardingProgress({ index, count }: { index: number; count: number }) {
  const { colors } = useTheme();
  const reduce = useReduceMotion();
  const fills = useRef<Animated.Value[]>([]);
  // One value per segment; a step that appears later (the groups once the central data came) adds one, already in place.
  while (fills.current.length < count) fills.current.push(new Animated.Value(fills.current.length < index ? 1 : 0));
  useEffect(() => {
    const moves = fills.current.slice(0, count).map((fill, i) => {
      const target = i < index ? 1 : 0;
      if (reduce) {
        fill.setValue(target);
        return null;
      }
      return Animated.timing(fill, { toValue: target, duration: FILL_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    });
    const running = moves.filter((move): move is Animated.CompositeAnimation => move !== null);
    if (running.length) Animated.parallel(running).start();
  }, [index, count, reduce]);
  return (
    <View style={styles.bar} accessible accessibilityRole="progressbar" accessibilityLabel={`Schritt ${index} von ${count}`}>
      {fills.current.slice(0, count).map((fill, i) => (
        <View key={i} style={[styles.segment, { backgroundColor: colors.border }]}>
          <Animated.View style={[styles.fill, { backgroundColor: colors.accentText, transform: [{ scaleX: fill }] }]} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flex: 1, flexDirection: "row", alignItems: "center", gap: SPACE.xs, height: HEIGHT },
  segment: { flex: 1, height: HEIGHT, borderRadius: RADIUS.pill, overflow: "hidden" },
  fill: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, transformOrigin: "left" },
});
