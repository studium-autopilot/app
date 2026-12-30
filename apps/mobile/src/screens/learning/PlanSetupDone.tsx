import { useEffect, useState } from "react";
import { Animated, AppState, Easing, Pressable, StyleSheet } from "react-native";
import { useSnapshotSelector } from "../../state/store";
import { Poster, useReduceMotion } from "../../ui";
import { holdInFront } from "../onboarding/coverHold";
import { useScreenReader } from "../onboarding/useScreenReader";
import { PlanRings } from "./PlanRings";
import { ringsOpen } from "./ringModel";

/** The light has run round and the sentence is read. */
const HOLD_MS = 1900;
const LEAVE_MS = 420;

/**
 * The lock open: one moment over the plan that was just made, which stands ready underneath. It leaves by itself or at a tap,
 * growing past the student; under Reduce Motion it only fades. For VoiceOver and TalkBack it stays until the tap: leaving on its
 * own would cut its sentence off. `ready`: the plan is written, so there is something to leave for.
 */
export function PlanSetupDone({ ready, onEnd }: { ready: boolean; onEnd: () => void }) {
  const plan = useSnapshotSelector((s) => s.plan);
  // As the lock was: the plan being written under it would swap the rings while they turn.
  const [modules] = useState(() => ringsOpen(plan));
  const reduce = useReduceMotion();
  const read = useScreenReader();
  const [leave] = useState(() => new Animated.Value(0));
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    if (!ready || read !== false || leaving) return;
    return holdInFront(AppState, HOLD_MS, () => setLeaving(true));
  }, [ready, read, leaving]);
  useEffect(() => {
    if (!leaving) return;
    const move = Animated.timing(leave, {
      toValue: 1,
      duration: LEAVE_MS,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    });
    move.start(({ finished }) => finished && onEnd());
    return () => move.stop();
  }, [leaving, leave, onEnd]);
  return (
    <Animated.View
      accessibilityViewIsModal
      style={[
        StyleSheet.absoluteFill,
        {
          opacity: leave.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
          transform: reduce ? [] : [{ scale: leave.interpolate({ inputRange: [0, 1], outputRange: [1, 1.18] }) }],
        },
      ]}
    >
      <Poster headline="Dein Lernplan steht." art={(size) => <PlanRings modules={modules} size={size} />} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Dein Lernplan steht. Ansehen"
        disabled={!ready}
        onPress={() => setLeaving(true)}
        style={StyleSheet.absoluteFill}
      />
    </Animated.View>
  );
}
