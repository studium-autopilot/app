import { useEffect, useRef } from "react";
import { Animated, Easing, Platform } from "react-native";

/**
 * A value running from 0 to 1 again and again while `on`, or only `times` times; it rests at 0 otherwise. Drives transforms and
 * opacity alone.
 */
export function useLoop(duration: number, on: boolean, times = -1): Animated.Value {
  const value = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!on) {
      value.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.timing(value, { toValue: 1, duration, easing: Easing.linear, useNativeDriver: Platform.OS !== "web" }),
      { iterations: times },
    );
    loop.start();
    return () => loop.stop();
  }, [value, duration, on, times]);
  return value;
}

/** A soft swing between `from` and `to` over one run of a loop. */
export function swing(value: Animated.Value, from: number, to: number, unit = "") {
  const steps = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1];
  const outputs = steps.map((step) => from + (to - from) * (0.5 - Math.cos(step * 2 * Math.PI) / 2));
  return unit
    ? value.interpolate({ inputRange: steps, outputRange: outputs.map((output) => `${output}${unit}`) })
    : value.interpolate({ inputRange: steps, outputRange: outputs });
}
