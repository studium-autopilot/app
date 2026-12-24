import {
  isOtherProgramme,
  PROGRAMMES,
  programmeOf,
  semesterOfDate,
  studySemesterNumber,
} from "@studium-autopilot/core";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { shallowEqual, useSnapshotSelector } from "../../state/store";
import { Button, SPACE, Txt, useLayout, useReduceMotion, useTheme } from "../../ui";
import { useNow } from "../model/useNow";
import { takeStart, type Start } from "./arrival";
import { PlanChart } from "./PlanChart";
import { planOf, semesterLine } from "./planModel";
import { StageCard } from "./StageCards";
import { useStageRoom } from "./stageRoom";
import { useScreenReader } from "./useScreenReader";

/** Long enough to read the two sentences. */
const HOLD_MS = 2200;
const LIFT_MS = 520;
/** What the words and the plan's card take of the height round an iPad's plan. */
const WORDS = 320;
/** Under this width, counted at the default text size, "Willkommen," doesn't fit a line at the word mark's size. */
const NARROW = 360;

/**
 * The end of the first start: one moment that says it worked, over Heute, which is mounted and loading underneath. It lifts by
 * itself, or at a tap; under Reduce Motion it fades. For VoiceOver and TalkBack it says its words and stays until "Weiter": a
 * page that leaves on its own would cut them off.
 */
export function ArrivalCover() {
  const { setUp, waiting, connected } = useSnapshotSelector(
    (s) => ({
      setUp: s.ready && s.onboarded,
      waiting: s.ready && !s.onboarded,
      connected: s.connections.uniLogin.userName !== null,
    }),
    shallowEqual,
  );
  const [start, setStart] = useState<Start | null>(null);
  const wasWaiting = useRef(false);
  useLayoutEffect(() => {
    if (setUp && wasWaiting.current) setStart(takeStart());
    wasWaiting.current = waiting;
  }, [setUp, waiting]);
  const end = useCallback(() => setStart(null), []);
  if (start === null) return null;
  return <Cover title={start.name ? `Willkommen, ${start.name}.` : "Willkommen."} connected={connected} onEnd={end} />;
}

/** Runs `then` when two frames in a row have been drawn; returns how to call it off. */
function afterFrames(then: () => void): () => void {
  let id = requestAnimationFrame(() => {
    id = requestAnimationFrame(then);
  });
  return () => cancelAnimationFrame(id);
}

export function Cover({ title, connected, onEnd }: { title: string; connected: boolean; onEnd: () => void }) {
  const { colors } = useTheme();
  const { width, height, fontScale } = useWindowDimensions();
  const reduce = useReduceMotion();
  const read = useScreenReader();
  const [lift] = useState(() => new Animated.Value(0));
  const [left, setLeft] = useState(false);
  const next = connected
    ? "Unterlagen, Stundenplan und Postfach kommen gerade von der Uni."
    : "Den Uni-Login kannst du jederzeit nachholen.";
  useEffect(() => {
    if (read) AccessibilityInfo.announceForAccessibility(`${title} ${next}`);
  }, [read, title, next]);
  // Heute mounts underneath and can block for longer than the hold: count from the first frame that shows the words, and lift
  // only once frames come again, or the cover would lift off an empty page.
  useEffect(() => {
    if (read !== false || left) return;
    let hold: ReturnType<typeof setTimeout> | undefined;
    const stop = afterFrames(() => {
      hold = setTimeout(() => setLeft(true), HOLD_MS);
    });
    return () => {
      stop();
      clearTimeout(hold);
    };
  }, [read, left]);
  useEffect(() => {
    if (!left) return;
    const move = Animated.timing(lift, {
      toValue: 1,
      duration: LIFT_MS,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: true,
    });
    const stop = afterFrames(() => move.start(({ finished }) => finished && onEnd()));
    return () => {
      stop();
      move.stop();
    };
  }, [left, lift, onEnd]);
  return (
    <Animated.View
      accessibilityViewIsModal
      style={[
        StyleSheet.absoluteFill,
        styles.cover,
        { backgroundColor: colors.stage },
        reduce
          ? { opacity: lift.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }
          : { transform: [{ translateY: lift.interpolate({ inputRange: [0, 1], outputRange: [0, -height] }) }] },
      ]}
    >
      {/* A tap means "on with it": it lifts the cover and never lands on a page the student can't see. */}
      <Pressable accessible={false} onPress={() => setLeft(true)} style={StyleSheet.absoluteFill} />
      <ScrollView pointerEvents={read ? "auto" : "none"} contentContainerStyle={styles.page}>
        <View style={styles.column}>
          <View style={styles.words} accessibilityLiveRegion="polite">
            <View accessibilityRole="header">
              <Txt
                variant={width < NARROW * Math.max(1, fontScale) ? "display" : "hero"}
                style={{ color: colors.onStage }}
              >
                {title}
              </Txt>
            </View>
            <Txt variant="body" style={{ color: colors.onStageMuted }}>
              {next}
            </Txt>
          </View>
          <ArrivalPlan />
          {read ? <Button label="Weiter" wide onPress={() => setLeft(true)} /> : null}
        </View>
      </ScrollView>
    </Animated.View>
  );
}

/** The student's plan as they just made it; nothing for a programme without one. */
function ArrivalPlan() {
  const { regular } = useLayout();
  const { height } = useWindowDimensions();
  const roomy = useStageRoom();
  const { today } = useNow();
  const study = useSnapshotSelector((s) => s.study);
  if (!roomy || isOtherProgramme(study.profile)) return null;
  const programme = PROGRAMMES.find((p) => p.id === programmeOf(study.profile))?.name;
  const n = studySemesterNumber(study.profile, today, semesterOfDate(today));
  const plan = planOf(study, study.profile.track ?? "open");
  if (!plan) return null;
  const line = regular ? null : semesterLine(plan, n ?? 1);
  return (
    <StageCard label={programme} end={n ? `${n}. Fachsemester` : undefined}>
      <PlanChart
        plan={plan}
        id="arrival"
        now={n}
        height={regular ? Math.min(420, height - WORDS) : 190}
        names={regular}
      />
      {line ? (
        <Txt variant="small" hyphens={false}>
          {line}
        </Txt>
      ) : null}
    </StageCard>
  );
}

const styles = StyleSheet.create({
  cover: { zIndex: 10 },
  page: { flexGrow: 1, justifyContent: "center", padding: SPACE.xl },
  column: { width: "100%", maxWidth: 720, alignSelf: "center", gap: SPACE.xxl },
  words: { gap: SPACE.m },
});
