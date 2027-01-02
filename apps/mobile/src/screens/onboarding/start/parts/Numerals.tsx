import * as Haptics from "expo-haptics";
import { useEffect, useRef, type ComponentRef } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import Animated, {
  interpolate,
  interpolateColor,
  useAnimatedStyle,
  useDerivedValue,
  withSpring,
  type SharedValue,
} from "react-native-reanimated";
import { useTheme } from "../../../../ui";
import { DISPLAY_FONT, withAlpha } from "../../../../ui/tokens";
import { SIDE } from "./place";
import { WIDE } from "../world/shots";

const LARGE = 40;
const REST = 26 / LARGE;
const HEIGHT = 58;
/** From one number to the next, and how far the word behind the chosen one pushes the others. */
const STEP = 44;
const WORD = ". Semester";
const WORD_WIDTH = 206;
/** How wide each number stands at `LARGE` in the display face: the word's full stop follows it as closely as in print. */
const WIDTHS = [15, 21, 20, 23, 20, 22, 19, 21, 22, 39, 30, 36];

interface NumeralsProps {
  count: number;
  /** Null until the student says it: none is chosen for them. */
  value: number | null;
  still: boolean;
  wide: boolean;
  onChange: (n: number) => void;
}

/** Beside every number: all of them stand small and none has a word. */
const NONE = 40;
const spring = { mass: 0.9, stiffness: 190, damping: 20 };

/** An iPad's row is the same one, drawn larger. */
const drawn = (wide: boolean) => {
  const by = wide ? WIDE : 1;
  return { large: LARGE * by, height: HEIGHT * by, step: STEP * by, word: WORD_WIDTH * by, by };
};

/** The study semesters side by side, as their roads lie on the ground. The chosen one is said in full: "3. Semester". */
export function Numerals({ count, value, still, wide, onChange }: NumeralsProps) {
  const { colors } = useTheme();
  const { height, step, word } = drawn(wide);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const at = useDerivedValue(() => (value === null ? NONE : still ? value : withSpring(value, spring)), [value, still]);
  useEffect(() => {
    scroll.current?.scrollTo({ x: Math.max(0, ((value ?? 1) - 3) * step), animated: !still });
  }, [value, still, step]);
  return (
    <View style={[styles.row, { height }]}>
      <ScrollView
        ref={scroll}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ width: SIDE + count * step + word + SIDE, height }}
        accessibilityRole="radiogroup"
        accessibilityLabel="In welchem Semester bist du?"
      >
        {Array.from({ length: count }, (_, i) => i + 1).map((n) => (
          <Numeral
            key={n}
            n={n}
            at={at}
            wide={wide}
            chosen={n === value}
            onPress={() => {
              void Haptics.selectionAsync();
              onChange(n);
            }}
          />
        ))}
      </ScrollView>
      {/* The row runs on past the edge: it fades there, so no number is cut. */}
      <View
        pointerEvents="none"
        style={[
          styles.fade,
          { backgroundImage: `linear-gradient(to right, ${withAlpha(colors.bg, 0)}, ${colors.bg} 88%)` },
        ]}
      />
    </View>
  );
}

interface NumeralProps {
  n: number;
  at: SharedValue<number>;
  wide: boolean;
  chosen: boolean;
  onPress: () => void;
}

function Numeral({ n, at, wide, chosen, onPress }: NumeralProps) {
  const { colors } = useTheme();
  const { large, height, step, word: room, by } = drawn(wide);
  const text = { fontSize: large, lineHeight: height };
  const place = useAnimatedStyle(() => ({
    // Everything behind the chosen one makes room for its word.
    transform: [{ translateX: SIDE + (n - 1) * step + Math.max(0, Math.min(1, n - at.value)) * (room - 22 * by) }],
  }));
  const number = useAnimatedStyle(() => {
    const near = Math.max(0, 1 - Math.abs(n - at.value));
    return {
      color: interpolateColor(at.value > 30 ? 0.62 : near, [0, 1], [colors.faint, colors.text]),
      transform: [{ scale: REST + (1 - REST) * near }],
    };
  });
  const word = useAnimatedStyle(() => {
    const near = Math.max(0, 1 - Math.abs(n - at.value));
    return { opacity: interpolate(near, [0.55, 1], [0, 1], "clamp"), transform: [{ translateX: (1 - near) * -14 }] };
  });
  return (
    <Animated.View style={[styles.item, { height }, place]}>
      <Pressable
        onPress={onPress}
        accessibilityRole="radio"
        accessibilityState={{ checked: chosen }}
        accessibilityLabel={`${n}. Semester`}
        style={{ height, width: chosen ? step + room : step }}
      >
        <Animated.Text allowFontScaling={false} style={[styles.text, text, styles.numeral, number]}>
          {n}
        </Animated.Text>
        <Animated.Text
          allowFontScaling={false}
          style={[
            styles.text,
            text,
            styles.word,
            { left: (WIDTHS[n - 1] ?? 40) * by, width: room + 40, color: colors.text },
            word,
          ]}
        >
          {WORD}
        </Animated.Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: { marginHorizontal: -SIDE, marginTop: 10 },
  fade: { position: "absolute", right: 0, top: 0, bottom: 0, width: 56 },
  item: { position: "absolute", left: 0, top: 0 },
  text: { fontFamily: DISPLAY_FONT, includeFontPadding: false },
  numeral: { position: "absolute", left: 0, top: 0, transformOrigin: "left 72%" },
  word: { position: "absolute", top: 0 },
});
