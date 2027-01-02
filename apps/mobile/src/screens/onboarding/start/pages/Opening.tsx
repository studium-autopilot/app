import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle, type SharedValue } from "react-native-reanimated";
import { displayLineHeight, Txt } from "../../../../ui";
import { SIDE, underTitle } from "../parts/place";
import { Show } from "../parts/Show";
import { WeekWords } from "./WeekWords";
import { sized, type Frame } from "../world/shots";

const SIZE = 42;
const LINES = ["Dein Semester", "liegt vor dir."];

/** The finger's way along the road, where the road can be pushed. */
export interface Travelled {
  ahead: SharedValue<number>;
  /** From one week to the next, on the ground. */
  week: number;
  /** What to say about each of them, by its distance from this one. */
  weeks: ReadonlyMap<number, string>;
}

/** The first words, on the sky over the road, and what the app is for. They stand there with the page itself. */
export function Opening({
  on,
  still,
  frame,
  travelled,
  onFoot,
}: {
  on: boolean;
  still: boolean;
  frame: Frame;
  travelled: Travelled | null;
  /** Where these words end on the screen. */
  onFoot: (y: number) => void;
}) {
  const size = sized(frame.height < 700 ? 36 : SIZE, frame);
  const top = frame.top + (frame.height < 700 ? 18 : 38);
  return (
    <View
      style={[styles.words, { top }]}
      pointerEvents="none"
      onLayout={(event) => on && onFoot(top + event.nativeEvent.layout.height)}
    >
      <View accessible accessibilityRole="header" accessibilityLabel={LINES.join(" ")}>
        {LINES.map((line) => (
          <Show key={line} on={on} atOnce still={still}>
            <Txt variant="hero" style={{ fontSize: size, lineHeight: displayLineHeight(size) - 4 }}>
              {line}
            </Txt>
          </Show>
        ))}
      </View>
      <Show on={on} atOnce still={still} style={styles.under}>
        {travelled ? (
          <Along travelled={travelled} frame={frame}>
            <About frame={frame} />
          </Along>
        ) : (
          <About frame={frame} />
        )}
      </Show>
    </View>
  );
}

const About = ({ frame }: { frame: Frame }) => (
  <Txt variant="body" style={underTitle(frame)}>
    Vorlesungen, Übungen, Abgaben und Prüfungen aus ILIAS und Alma.
  </Txt>
);

/** Once the road is pushed, the line says where on it one is instead. */
function Along({ travelled, frame, children }: { travelled: Travelled; frame: Frame; children: ReactNode }) {
  const { ahead, week } = travelled;
  const says = useAnimatedStyle(() => ({ opacity: 1 - Math.min(1, Math.abs(ahead.value) / (week * 0.42)) }));
  const there = useAnimatedStyle(() => ({
    opacity: Math.max(0, Math.min(1, (Math.abs(ahead.value) / week - 0.42) / 0.2)),
  }));
  return (
    <>
      <Animated.View style={says}>{children}</Animated.View>
      <Animated.View style={[styles.week, there]}>
        <WeekWords {...travelled} style={underTitle(frame)} />
      </Animated.View>
    </>
  );
}

const styles = StyleSheet.create({
  words: { position: "absolute", left: SIDE, right: SIDE },
  under: { marginTop: 8, maxWidth: 520 },
  week: { position: "absolute", left: 0, top: 0 },
});
