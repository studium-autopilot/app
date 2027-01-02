import {
  isOtherProgramme,
  PROGRAMMES,
  programmeOf,
  semesterOfDate,
  studySemesterNumber,
  unitOf,
} from "@studium-autopilot/core";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  AppState,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { endArrival, raiseArrival, useArrival } from "../../runtime/arrival";
import { shallowEqual, useSnapshotSelector } from "../../state/store";
import { Button, SPACE, Txt, useLayout, useReduceMotion, useTheme } from "../../ui";
import { planElsewhere } from "../model/planElsewhere";
import { useNow } from "../model/useNow";
import { afterFrames, holdInFront } from "./coverHold";
import { numbersRow, PlanChart } from "./PlanChart";
import { namesFit, pastPlan, planOf, semesterLine } from "./planModel";
import { StageCard } from "./StageCards";
import { useStageRoom } from "./stageRoom";
import { useScreenReader } from "./useScreenReader";

/** Long enough to read the two sentences. */
const HOLD_MS = 2200;
const LIFT_MS = 520;
/** What the words and the plan's card take of the height round an iPad's plan. */
const WORDS = 320;
/** The words' and the plan's column at its widest. */
const WIDEST = 720;
/** Under this width, counted at the default text size, "Willkommen," doesn't fit a line at the word mark's size. */
const NARROW = 360;

/**
 * The end of the first start: one moment that says it worked, over Heute, which is mounted and loading underneath. It lifts by
 * itself, or at a tap; under Reduce Motion it fades. For VoiceOver and TalkBack it says its words and stays until "Weiter": a
 * page that leaves on its own would cut them off.
 */
export function ArrivalCover() {
  const start = useArrival();
  const { setUp, waiting, connected, elsewhere } = useSnapshotSelector(
    (s) => ({
      setUp: s.ready && s.onboarded,
      waiting: s.ready && !s.onboarded,
      connected: s.connections.uniLogin.userName !== null,
      elsewhere: start !== null && planElsewhere(s.study.catalog).timetable !== undefined,
    }),
    shallowEqual,
  );
  const wasWaiting = useRef(false);
  useLayoutEffect(() => {
    if (setUp && wasWaiting.current) raiseArrival();
    wasWaiting.current = waiting;
  }, [setUp, waiting]);
  if (start === null) return null;
  return (
    <Cover
      title={start.name ? `Willkommen, ${start.name}.` : "Willkommen."}
      connected={connected}
      elsewhere={elsewhere}
      onEnd={endArrival}
    />
  );
}

/** What comes now. `elsewhere`: the timetable is in a portal of the faculty's own, so it doesn't. */
export const comesNext = (connected: boolean, elsewhere: boolean): string =>
  connected
    ? `Unterlagen${elsewhere ? "" : ", Stundenplan"} und Postfach kommen gerade von der Uni.`
    : "Den Uni-Login kannst du jederzeit nachholen.";

export function Cover({
  title,
  connected,
  elsewhere = false,
  onEnd,
}: {
  title: string;
  connected: boolean;
  elsewhere?: boolean;
  onEnd: () => void;
}) {
  const { colors } = useTheme();
  const { width, height, fontScale } = useWindowDimensions();
  const reduce = useReduceMotion();
  const read = useScreenReader();
  const [lift] = useState(() => new Animated.Value(0));
  const [left, setLeft] = useState(false);
  const next = comesNext(connected, elsewhere);
  useEffect(() => {
    if (read) AccessibilityInfo.announceForAccessibility(`${title} ${next}`);
  }, [read, title, next]);
  // Heute mounts underneath and can block for longer than the hold: count from the first frame that shows the words, and lift
  // only once frames come again, or the cover would lift off an empty page.
  useEffect(() => {
    if (read !== false || left) return;
    return holdInFront(AppState, HOLD_MS, () => setLeft(true));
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
  const { width, height, fontScale } = useWindowDimensions();
  const roomy = useStageRoom();
  const { today } = useNow();
  const study = useSnapshotSelector((s) => s.study);
  if (!roomy || isOtherProgramme(study.profile)) return null;
  const programme = PROGRAMMES.find((p) => p.id === programmeOf(study.profile))?.name;
  const n = studySemesterNumber(study.profile, today, semesterOfDate(today));
  const plan = planOf(study, study.profile.track ?? "open");
  if (!plan) return null;
  const unit = unitOf(study.catalog);
  const tall = regular ? Math.min(420, height - WORDS) : 190;
  const area = { width: Math.min(WIDEST, width - 2 * SPACE.xl) - 2 * SPACE.m, height: tall - numbersRow(fontScale) };
  const named = regular && namesFit(plan, area, unit, fontScale);
  const line = named && !pastPlan(plan, n) ? null : semesterLine(plan, n ?? 1);
  return (
    <StageCard label={programme} end={n ? `${n}. Fachsemester` : undefined}>
      <PlanChart plan={plan} id="arrival" now={n} height={tall} names={named} unit={unit} />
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
  column: { width: "100%", maxWidth: WIDEST, alignSelf: "center", gap: SPACE.xxl },
  words: { gap: SPACE.m },
});
