import { useEffect, useRef, type ComponentRef, type ReactNode, type RefObject } from "react";
import {
  Animated,
  Keyboard,
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CENTRED_SCROLL, focusedField, SPACE, Txt, useLayout, useTheme, withAlpha } from "../../ui";
import { ExampleCards } from "./ExampleCards";
import type { Flow } from "./flow";
import { PlanCard } from "./PlanCard";
import { scrollForKeyboard } from "./scrollForKeyboard";
import { FolderCard, GreetingCard, InterestsCard, LoginCard } from "./StageCards";
import { useStageRoom } from "./stageRoom";
import { StepBar, useKeyboardUp, Wordmark } from "./StageChrome";

/** A page a student reads and answers, not a list of cards: wider than the app's own page margin. */
const MARGIN = 20;
/** On the narrowest phones the degrees' four tabs need the width. */
const NARROW = { width: 360, margin: 12 } as const;
const WIDE_MARGIN = 48;
/** The stage's share of a wide iPad: the plan names its modules, the question keeps a phone's width. */
const STAGE_SHARE = 0.54;
/** What stands on the stage after the programme step is always this high, so no question jumps from step to step. */
const SLOT = { phone: 184, tablet: 320 } as const;
/** From this height on a phone's greeting stays in sight over the keyboard while the student types their name. */
const ROOM_FOR_GREETING = 780;

/**
 * The first start's page: every answer changes something the student can see. A slate stage holds real pieces of the app: the
 * programme's own model plan is laid down the moment it is picked, the study start marks today's semester in it, the first name
 * stands in Heute's greeting. The question lies under the stage on a phone and an upright iPad, beside it on a wide one, and
 * under the question "Deine Angaben" leads back to every answer. The step's button keeps one place, at the foot of its column.
 * Where the stage would take the question's room (a phone on its side, the largest text sizes, the keyboard) it is only the way
 * back and the progress bar.
 */
export function OnboardingFrame({ flow }: { flow: Flow }) {
  const { wide } = useLayout();
  const roomy = useStageRoom();
  return wide && roomy ? <Beside flow={flow} /> : <Under flow={flow} roomy={roomy} />;
}

/** The piece of the app the step changes; null for the steps about the studies, which change the plan. */
function stepCard(flow: Flow, fill: boolean): ReactNode {
  switch (flow.step) {
    case "about":
      return <GreetingCard flow={flow} fill={fill} />;
    case "interests":
      return <InterestsCard fill={fill} />;
    case "storage":
      return <FolderCard flow={flow} fill={fill} />;
    case "login":
      return <LoginCard fill={fill} />;
    default:
      return null;
  }
}

/** The question and its choices, and under them the way back to the answers before. */
function Question({ flow, typing }: { flow: Flow; typing: boolean }) {
  return (
    <>
      <Animated.View style={[styles.step, flow.motion]}>
        {flow.title ? (
          <View accessibilityRole="header">
            <Txt variant="display">{flow.title}</Txt>
          </View>
        ) : null}
        {flow.body}
      </Animated.View>
      {/* Under the keyboard, and past the fields the page scrolls to. */}
      {typing ? null : flow.summary}
    </>
  );
}

/** Once the keyboard is up, the field the student types into stands at the top of what is left, what belongs to it under it. */
function useKeyboardScroll(): RefObject<ComponentRef<typeof ScrollView> | null> {
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    const shown = Keyboard.addListener("keyboardDidShow", () => {
      const page = scroll.current;
      if (page) scrollForKeyboard(page, focusedField());
    });
    return () => shown.remove();
  }, []);
  return scroll;
}

/** The foot of the step's column: its button, and a long step faded out above it instead of being cut. */
function Foot({ flow, margin, bottom }: { flow: Flow; margin: number; bottom: number }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.foot, { paddingHorizontal: margin, paddingBottom: bottom }]}>
      <View
        pointerEvents="none"
        style={[styles.fade, { backgroundImage: `linear-gradient(to top, ${colors.bg}, ${withAlpha(colors.bg, 0)})` }]}
      />
      {flow.action}
    </View>
  );
}

/** A phone and an upright iPad: the stage on top, the question under it. */
function Under({ flow, roomy }: { flow: Flow; roomy: boolean }) {
  const { colors } = useTheme();
  const { regular, side } = useLayout();
  const { width, height, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const typing = useKeyboardUp();
  const scroll = useKeyboardScroll();
  const margin = Math.max(regular ? WIDE_MARGIN : width < NARROW.width ? NARROW.margin : MARGIN, side);
  const examples = flow.step === "welcome" && !flow.fromObsidian && roomy;
  return (
    <KeyboardAvoidingView behavior="padding" style={[styles.flex, { backgroundColor: colors.bg }]}>
      <View
        style={[
          styles.stage,
          {
            backgroundColor: colors.stage,
            paddingTop: insets.top,
            paddingHorizontal: regular ? margin : Math.max(Math.min(SPACE.l, margin), side),
          },
          examples ? styles.stageWelcome : null,
        ]}
      >
        {flow.onBack && flow.count ? (
          <StepBar onBack={flow.onBack} index={flow.count.index} count={flow.count.count} onStage />
        ) : (
          <View style={styles.wordmark}>
            <Wordmark />
          </View>
        )}
        {examples ? <ExampleCards /> : null}
        {roomy && !examples ? (
          <Pieces
            flow={flow}
            regular={regular}
            typing={typing}
            tall={height >= ROOM_FOR_GREETING}
            slot={(regular ? SLOT.tablet : SLOT.phone) * Math.max(1, fontScale)}
          />
        ) : null}
      </View>
      {/* A page of its own per step: the next one starts at its top, not where the student scrolled to their programme. */}
      <ScrollView
        key={flow.step}
        ref={scroll}
        style={examples ? styles.fit : CENTRED_SCROLL}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.question, { paddingHorizontal: margin }]}
      >
        <Question flow={flow} typing={typing} />
      </ScrollView>
      <Foot flow={flow} margin={margin} bottom={Math.max(insets.bottom, SPACE.l)} />
    </KeyboardAvoidingView>
  );
}

/** What the stage over the question holds: the plan or the step's piece, on an iPad both side by side. */
function Pieces({
  flow,
  regular,
  typing,
  tall,
  slot,
}: {
  flow: Flow;
  regular: boolean;
  typing: boolean;
  tall: boolean;
  slot: number;
}) {
  const card = stepCard(flow, true);
  if (typing && !regular) return flow.step === "about" && tall ? <GreetingCard flow={flow} /> : null;
  if (regular)
    return (
      <View style={[styles.row, styles.pieces, { height: slot }]}>
        <View style={styles.plan}>
          {/* Beside the step's piece the columns are too narrow for names. */}
          <PlanCard flow={flow} size={card ? "card" : "named"} />
        </View>
        {card ? <Animated.View style={[styles.piece, flow.motion]}>{card}</Animated.View> : null}
      </View>
    );
  if (flow.step === "programme") return <PlanCard flow={flow} size="strip" />;
  return (
    <View style={{ height: slot }}>
      {card ? (
        <Animated.View style={[styles.whole, flow.motion]}>{card}</Animated.View>
      ) : (
        <PlanCard flow={flow} size="card" />
      )}
    </View>
  );
}

/** A wide iPad: the stage takes the left of the screen to its edges, the plan with its modules' names, the step's piece under it. */
function Beside({ flow }: { flow: Flow }) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const typing = useKeyboardUp();
  const scroll = useKeyboardScroll();
  const welcome = flow.step === "welcome";
  const card = stepCard(flow, false);
  return (
    <View style={[styles.flex, styles.row, { backgroundColor: colors.bg }]}>
      <View
        style={[
          styles.wideStage,
          {
            width: Math.round(width * STAGE_SHARE),
            backgroundColor: colors.stage,
            paddingTop: insets.top + SPACE.xl,
            paddingBottom: Math.max(insets.bottom, WIDE_MARGIN),
          },
        ]}
      >
        <Wordmark />
        {welcome && !flow.fromObsidian ? (
          <ExampleCards />
        ) : (
          <>
            <View style={styles.widePlan}>
              <PlanCard flow={flow} size="named" />
            </View>
            {card ? <Animated.View style={flow.motion}>{card}</Animated.View> : null}
          </>
        )}
      </View>
      <KeyboardAvoidingView behavior="padding" style={styles.flex}>
        {/* The stage's colour runs on under the status bar: its clock and battery are light on the whole width. */}
        <View style={{ height: insets.top, backgroundColor: colors.stage }} />
        {flow.count ? (
          <View style={styles.wideBar}>
            <StepBar onBack={flow.onBack} index={flow.count.index} count={flow.count.count} onStage={false} />
          </View>
        ) : null}
        <ScrollView
          key={flow.step}
          ref={scroll}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.question, styles.wideScroll, welcome ? styles.low : null]}
        >
          <Question flow={flow} typing={typing} />
        </ScrollView>
        <Foot flow={flow} margin={WIDE_MARGIN} bottom={Math.max(insets.bottom, WIDE_MARGIN)} />
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  fit: { flexGrow: 0 },
  row: { flexDirection: "row" },
  stage: { paddingBottom: SPACE.l, gap: SPACE.s },
  stageWelcome: { flex: 1, overflow: "hidden", gap: SPACE.m },
  wordmark: { paddingTop: SPACE.l, paddingBottom: SPACE.xs },
  pieces: { gap: SPACE.m },
  plan: { flex: 3 },
  piece: { flex: 2 },
  whole: { flex: 1 },
  question: { paddingTop: SPACE.l, paddingBottom: SPACE.xl, gap: SPACE.xxl },
  step: { gap: SPACE.l },
  foot: { paddingTop: SPACE.m },
  fade: { position: "absolute", left: 0, right: 0, bottom: "100%", height: SPACE.xl },
  wideStage: { paddingHorizontal: WIDE_MARGIN, gap: SPACE.xl, overflow: "hidden" },
  widePlan: { flex: 1, minHeight: 0 },
  wideBar: { paddingHorizontal: WIDE_MARGIN, paddingTop: SPACE.xl },
  wideScroll: { flexGrow: 1, paddingHorizontal: WIDE_MARGIN, paddingTop: SPACE.xl },
  // The welcome's words stand right over their button, which is where every step's is.
  low: { justifyContent: "flex-end" },
});
