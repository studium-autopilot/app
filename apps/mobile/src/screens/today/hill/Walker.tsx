import { useEffect, useMemo, useRef } from "react";
import { Animated, Easing, Platform, StyleSheet } from "react-native";
import type { SceneFrame } from "../scene/drawing";
import type { Light } from "../scene/light";
import { Drawing } from "../scene/SmallScene";
import { heightAt } from "./trail";
import { studentShapes } from "./walkShapes";

const STEPS = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1];

export interface WalkerProps {
  frame: SceneFrame;
  light: Light;
  month: number;
  /** Where they stand, and where their grade is now. */
  from: number;
  to: number;
  reached: boolean;
  /** The card is in front: only then they set off. */
  walking: boolean;
  onArrived: () => void;
}

/** The student at their grade, walking there along the path when it got better. */
export function Walker({ frame, light, month, from, to, reached, walking, onArrived }: WalkerProps) {
  const way = useRef(new Animated.Value(0)).current;
  const arrived = useRef(onArrived);
  arrived.current = onArrived;
  const setsOff = walking && from !== to;
  useEffect(() => {
    if (!setsOff) return;
    const run = Animated.timing(way, {
      toValue: 1,
      duration: 900 + Math.abs(to - from) * 22,
      delay: 350,
      easing: Easing.inOut(Easing.quad),
      useNativeDriver: Platform.OS !== "web",
    });
    run.start(({ finished }) => finished && arrived.current());
    return () => run.stop();
  }, [way, setsOff, from, to]);
  const shapes = useMemo(
    () => studentShapes(frame, light, to, month, reached && from === to),
    [frame, light, to, month, reached, from],
  );
  const { width, height, s } = frame;
  const places = STEPS.map((step) => from + (to - from) * step);
  const translateX = way.interpolate({ inputRange: STEPS, outputRange: places.map((x) => (x - to) * s) });
  const translateY = way.interpolate({
    inputRange: STEPS,
    outputRange: places.map((x) => (heightAt(to) - heightAt(x)) * s),
  });
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateX }, { translateY }] }]}>
      <Drawing width={width} height={height} shapes={shapes} />
    </Animated.View>
  );
}
