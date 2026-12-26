import { isOtherProgramme, semesterOfDate, studySemesterNumber } from "@studium-autopilot/core";
import { useEffect, useState } from "react";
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
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSnapshotSelector } from "../../../state/store";
import { Button, SPACE, TAP, Txt, useLayout, useReduceMotion, useTheme } from "../../../ui";
import { useNow } from "../../model/useNow";
import { afterFrames, holdInFront } from "../coverHold";
import { PlanChart } from "../PlanChart";
import { planOf, semesterLine } from "../planModel";
import type { StartDesign } from "../startDesign";
import { useScreenReader } from "../useScreenReader";
import { studyAnswers } from "./firstStart";
import { Question, usePageColumn, Wordmark } from "./PageShell";
import { Line } from "./SheetParts";
import { SlateTheme } from "./TrialStart";

const HOLD_MS = 2400;
const LEAVE_MS = 760;
const LINE_MS = 340;
const STAGGER_MS = 110;

/**
 * The end of the first start, on the page it was: the student's name where every question stood, and what they made. Then the words
 * go, the page takes Heute's colour, and Heute is there: no edge moves across the screen, so it fits whatever Heute looks like.
 */
export function TrialArrival({
  design,
  title,
  connected,
  onEnd,
}: {
  design: StartDesign;
  title: string;
  connected: boolean;
  onEnd: () => void;
}) {
  const { colors } = useTheme();
  const read = useScreenReader();
  const [leave] = useState(() => new Animated.Value(0));
  const [left, setLeft] = useState(false);
  const next = connected
    ? "Unterlagen, Stundenplan und Postfach kommen gerade von der Uni."
    : "Den Uni-Login kannst du jederzeit nachholen.";
  useEffect(() => {
    if (read) AccessibilityInfo.announceForAccessibility(`${title} ${next}`);
  }, [read, title, next]);
  useEffect(() => {
    if (read !== false || left) return;
    return holdInFront(AppState, HOLD_MS, () => setLeft(true));
  }, [read, left]);
  useEffect(() => {
    if (!left) return;
    const move = Animated.timing(leave, {
      toValue: 1,
      duration: LEAVE_MS,
      easing: Easing.inOut(Easing.quad),
      useNativeDriver: true,
    });
    const stop = afterFrames(() => move.start(({ finished }) => finished && onEnd()));
    return () => {
      stop();
      move.stop();
    };
  }, [left, leave, onEnd]);
  const fade = (from: number, to: number, outputRange: [number, number]) =>
    leave.interpolate({ inputRange: [from, to], outputRange, extrapolate: "clamp" });
  const page = (
    <Page title={title} next={next} sheet={design === "blatt"} onLeave={read ? () => setLeft(true) : null} />
  );
  return (
    <Animated.View
      accessibilityViewIsModal
      style={[StyleSheet.absoluteFill, styles.cover, { opacity: fade(0.55, 1, [1, 0]) }]}
    >
      <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg }]} />
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: fade(0, 0.5, [1, 0]) }]}>
        {design === "blatt" ? page : <SlateTheme>{page}</SlateTheme>}
      </Animated.View>
      {/* A tap means "on with it", and never lands on a page the student can't see. */}
      {read ? null : <Pressable accessible={false} onPress={() => setLeft(true)} style={StyleSheet.absoluteFill} />}
    </Animated.View>
  );
}

function Page({
  title,
  next,
  sheet,
  onLeave,
}: {
  title: string;
  next: string;
  sheet: boolean;
  onLeave: (() => void) | null;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { side, top } = usePageColumn(sheet ? 560 : 720);
  return (
    <View style={[styles.fill, { backgroundColor: colors.bg, paddingTop: insets.top + SPACE.xs }]}>
      <View style={[styles.bar, { paddingHorizontal: side }]}>
        <Wordmark />
      </View>
      <ScrollView contentContainerStyle={[styles.page, { paddingHorizontal: side, paddingTop: top }]}>
        <View accessibilityRole="header">
          <Question>{title}</Question>
        </View>
        {sheet ? <FilledSheet /> : <LaidPlan />}
        <Txt variant="body" tone="muted">
          {next}
        </Txt>
        {onLeave ? <Button label="Weiter" variant="main" wide onPress={onLeave} /> : null}
      </ScrollView>
    </View>
  );
}

/** The student's sheet, filled in: its lines set down one after the other. */
function FilledSheet() {
  const { today } = useNow();
  const study = useSnapshotSelector((s) => s.study);
  const n = studySemesterNumber(study.profile, today, semesterOfDate(today));
  const lines = [
    ...studyAnswers(study, { start: null, track: study.profile.track ?? "open", missingName: "" }),
    ...(n ? [{ step: "semester", label: "Semester", value: `${n}. Fachsemester` }] : []),
  ];
  return (
    <View>
      {lines.map(({ step, label, value }, i) => (
        <SetDown key={step} after={i * STAGGER_MS}>
          <Line label={label} value={value} />
        </SetDown>
      ))}
    </View>
  );
}

function SetDown({ after, children }: { after: number; children: React.ReactNode }) {
  const reduce = useReduceMotion();
  const [shown] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(shown, {
      toValue: 1,
      delay: reduce ? 0 : after + 200,
      duration: LINE_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [shown, after, reduce]);
  return <Animated.View style={{ opacity: shown }}>{children}</Animated.View>;
}

/** The programme's model plan in the app's module colours, on the slate; nothing for a programme without one. */
function LaidPlan() {
  const { regular } = useLayout();
  const { height } = useWindowDimensions();
  const { today } = useNow();
  const study = useSnapshotSelector((s) => s.study);
  if (isOtherProgramme(study.profile)) return null;
  const n = studySemesterNumber(study.profile, today, semesterOfDate(today));
  const plan = planOf(study, study.profile.track ?? "open");
  if (!plan) return null;
  const line = semesterLine(plan, n ?? 1);
  return (
    <View style={styles.plan}>
      <PlanChart
        plan={plan}
        id="arrival"
        now={n}
        height={Math.min(regular ? 460 : 320, height * 0.42)}
        names={regular}
        vivid
      />
      {line ? (
        <Txt variant="body" hyphens={false}>
          {line}
        </Txt>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  cover: { zIndex: 10 },
  fill: { flex: 1 },
  bar: { minHeight: TAP, justifyContent: "center" },
  page: { gap: SPACE.xl, paddingBottom: SPACE.xxl },
  plan: { gap: SPACE.m },
});
