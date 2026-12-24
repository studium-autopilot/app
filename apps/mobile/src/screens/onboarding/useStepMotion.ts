import { useEffect, useState } from "react";
import { Animated, Easing } from "react-native";
import { useReduceMotion } from "../../ui";
import type { OnboardingStep } from "./onboardingSteps";

/** How far a step slides in from the side it comes from, and how long it takes. */
const SLIDE = 24;
const SLIDE_MS = 260;

/** Each step slides in a little from the side it comes from; under Reduce Motion it fades in place. */
export function useStepMotion(step: OnboardingStep, direction: 1 | -1) {
  const reduce = useReduceMotion();
  const [motion] = useState(() => new Animated.Value(1));
  useEffect(() => {
    motion.setValue(0);
    Animated.timing(motion, {
      toValue: 1,
      duration: SLIDE_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [step, motion]);
  const translateX = reduce ? 0 : motion.interpolate({ inputRange: [0, 1], outputRange: [direction * SLIDE, 0] });
  return { opacity: motion, transform: [{ translateX }] };
}
