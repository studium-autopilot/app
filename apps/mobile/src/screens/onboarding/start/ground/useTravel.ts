import * as Haptics from "expo-haptics";
import { useMemo } from "react";
import { Gesture } from "react-native-gesture-handler";
import { withDecay, withDelay, withSequence, withSpring, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import type { World } from "../world/useWorld";
import { LANE } from "./useRoads";

/** How far one can look ahead, in weeks, and back. */
const FAR = 15;
const PAST = 2;
/** Points of the finger's way for a unit of the ground: a push goes further than the finger, or a semester took twenty. */
const GEAR = 24;
const THROW = 14;
/** How long a push rests where it ended before the road rolls back to today, in ms. */
const RESTS = 650;
const HOME = { mass: 1, stiffness: 42, damping: 13 };
/** To the side the ground goes with the finger, and a throw as far as this many points a second carry it. */
const ACROSS = 80;
const THROWN = 420;
/** This much of the way to the next road is enough to go there. */
const ENOUGH = LANE * 0.28;

const tick = () => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

/** The finger on the road, along it through the weeks. `week`: from one of them to the next, on the ground. */
export function useAlong({ ahead }: Pick<World, "ahead">, week: number, still: boolean) {
  return useMemo(() => {
    const [back, far] = [-PAST * week, FAR * week];
    return Gesture.Pan()
      .activeOffsetY([-8, 8])
      .onStart(() => scheduleOnRN(tick))
      .onUpdate((event) => {
        ahead.value = Math.max(back, Math.min(far, event.translationY / GEAR));
      })
      .onEnd((event) => {
        const rest = still ? withTiming(0, { duration: 1 }) : withSpring(0, HOME);
        ahead.value = withSequence(
          withDecay({ velocity: event.velocityY / THROW, deceleration: 0.9965, clamp: [back, far] }),
          withDelay(RESTS, rest),
        );
      });
  }, [ahead, week, still]);
}

/** Across it, from one semester's road to the next. */
export function useAcross({ aside }: Pick<World, "aside">, onStep: (by: 1 | -1) => void) {
  return useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetX([-12, 12])
        .onUpdate((event) => {
          aside.value = -event.translationX / ACROSS;
        })
        .onEnd((event) => {
          const thrown = -event.translationX / ACROSS - event.velocityX / THROWN;
          aside.value = withSpring(0, HOME);
          if (Math.abs(thrown) >= ENOUGH) scheduleOnRN(onStep, thrown > 0 ? 1 : -1);
        }),
    [aside, onStep],
  );
}
