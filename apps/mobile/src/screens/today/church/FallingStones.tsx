import { useEffect, useRef } from "react";
import { Animated, Easing, Platform, StyleSheet } from "react-native";
import type { Light } from "../scene/light";
import { chisel, type SceneFrame } from "../scene/drawing";
import { stonePaints } from "./churchShapes";
import { toneOf, type Stone } from "./stones";

/** A stone's way down, and how long after it the next one follows. */
const FALL = 560;
const AFTER = 170;
/** How far over its place it starts, in the church's measure. */
const HEIGHT = 40;
/** Falling faster and faster, one small hop, and still: a share of the way and the height left. */
const PATH = [
  [0, 1],
  [0.2, 0.93],
  [0.4, 0.73],
  [0.6, 0.4],
  [0.78, 0],
  [0.88, 0.045],
  [1, 0],
] as const;

/** New stones drop into their places one after the other; `onLanded` then lets the wall be drawn with them. */
export function FallingStones({
  frame,
  light,
  stones,
  onLanded,
}: {
  frame: SceneFrame;
  light: Light;
  stones: readonly Stone[];
  onLanded: () => void;
}) {
  const time = useRef(new Animated.Value(0)).current;
  const landed = useRef(onLanded);
  landed.current = onLanded;
  const whole = FALL + AFTER * (stones.length - 1);
  useEffect(() => {
    const run = Animated.timing(time, {
      toValue: 1,
      duration: whole,
      delay: 350,
      easing: Easing.linear,
      useNativeDriver: Platform.OS !== "web",
    });
    run.start(({ finished }) => finished && landed.current());
    return () => run.stop();
  }, [time, whole]);
  const { X, Y } = chisel(frame);
  const { s } = frame;
  const paints = stonePaints(light);
  return stones.map((stone, i) => {
    const at = (share: number) => (i * AFTER + share * FALL) / whole;
    return (
      <Animated.View
        key={`${stone.part}${stone.x}/${stone.h}`}
        style={[
          styles.stone,
          {
            left: X(stone.x + 0.25),
            top: Y(stone.h + stone.tall - 0.25),
            width: (stone.w - 0.5) * s,
            height: (stone.tall - 0.5) * s,
            backgroundColor: paints[toneOf(stone)],
            opacity: time.interpolate({
              inputRange: [at(0), at(0.12)],
              outputRange: [0, 1],
              extrapolate: "clamp",
            }),
            transform: [
              {
                translateY: time.interpolate({
                  inputRange: PATH.map(([share]) => at(share)),
                  outputRange: PATH.map(([, height]) => -height * HEIGHT * s),
                  extrapolate: "clamp",
                }),
              },
            ],
          },
        ]}
      />
    );
  });
}

const styles = StyleSheet.create({ stone: { position: "absolute" } });
