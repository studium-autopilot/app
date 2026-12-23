import { useEffect, useRef, type ComponentRef, type ReactNode } from "react";
import {
  Animated,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { sideColumns, stepColumn } from "./onboardingSteps";
import { scrollForKeyboard } from "./scrollForKeyboard";
import {
  appIconRadius,
  CENTRED_SCROLL,
  focusedField,
  Icon,
  SPACE,
  ICON as SYMBOL,
  TAP,
  Txt,
  useLayout,
  useTheme,
  withAlpha,
} from "../../ui";

import ICON from "../../../assets/icon.png";

/** The back chevron's size (a header action's): its box sits (44 − 20) / 2 pt inside its 44 pt target on each side. */
const BACK_SIZE = SYMBOL.bar;
/** The chevron's inset in its target: where its stroke begins, and where a bar across from it ends on the other side. */
const BACK_INSET = (TAP - BACK_SIZE) / 2;
/** Between "Deine Angaben" and the step on a wide iPad: a step further apart than a page's sections, so they read as two. */
const SIDE_GAP = SPACE.xxl;
/** The app's icon at the head of "Deine Angaben" on a wide iPad. */
const SIDE_ICON = 32;

/** Where a stacked step stands: from the top, at the bottom over its button (a phone: in the thumb's reach), or in the middle. */
export type Anchor = "top" | "bottom" | "centre";

export interface FrameParts {
  /** The way back; null on the welcome. */
  onBack: (() => void) | null;
  /** The progress bar; null on the welcome. */
  progress: ReactNode;
  /** A step whose field narrows a list: the keyboard brings the field to the top, its hits under it, not the page to its end. */
  fieldToTop: boolean;
  /** The step's question, in the serif; null on the welcome. */
  title: string | null;
  body: ReactNode;
  /** The step's button: Weiter or Los geht's, with "Von Obsidian umsteigen" on the welcome (not in the Windows app); on the login Verbinden with Später. */
  action: ReactNode;
  /** "Deine Angaben", or null where nothing is answered yet. */
  summary: ReactNode;
  /** The step's entrance (`OnboardingScreen`): it slides in from the side it comes from. */
  motion: Animated.WithAnimatedValue<StyleProp<ViewStyle>>;
}

/**
 * A phone and a narrow iPad: one column, "Deine Angaben" above the step. On a phone the step stands at the bottom, its question
 * right above its choices and those right above Weiter, pinned where the thumb is; what was answered sits at the top, and the
 * page between them stays empty. A step taller than the screen scrolls from the top, and the page's band fades it out above
 * Weiter. When the keyboard comes up the page scrolls to its end, where the fields are, or a search field to its top
 * (`fieldToTop`). On a narrow iPad the column takes about
 * two thirds of the width (`stepColumn`), and the button follows the step.
 */
export function StackedFrame({ parts, anchor }: { parts: FrameParts; anchor: Anchor }) {
  const { colors } = useTheme();
  const { margin, regular, width } = useLayout();
  const insets = useSafeAreaInsets();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const column = regular ? stepColumn(width, margin) : width - 2 * margin;
  const { fieldToTop } = parts;
  useEffect(() => {
    const shown = Keyboard.addListener("keyboardDidShow", () => {
      const page = scroll.current;
      if (page) scrollForKeyboard(page, fieldToTop ? focusedField() : null);
    });
    return () => shown.remove();
  }, [fieldToTop]);
  return (
    <KeyboardAvoidingView
      behavior="padding"
      style={[styles.flex, { backgroundColor: colors.bg, paddingTop: insets.top }]}
    >
      {parts.onBack ? (
        <View style={[styles.bar, regular ? { paddingHorizontal: margin } : null]}>
          <View style={[styles.column, styles.barLine, { maxWidth: regular ? column : width }]}>
            <BackButton onPress={parts.onBack} leading={regular} />
            {parts.progress}
            {/* On a phone the bar ends as far in from the edge as the chevron's stroke begins. */}
            {regular ? null : <View style={styles.barEnd} />}
          </View>
        </View>
      ) : null}
      <Animated.View style={[styles.flex, parts.motion]}>
        <ScrollView
          ref={scroll}
          style={CENTRED_SCROLL}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.content, { paddingHorizontal: margin }]}
        >
          <View style={[styles.column, styles.page, { maxWidth: column }]}>
            {parts.summary}
            {anchor === "top" ? null : <View style={styles.room} />}
            <Step parts={parts} />
            {regular ? <View style={styles.inline}>{parts.action}</View> : null}
            {anchor === "centre" ? <View style={styles.room} /> : null}
          </View>
        </ScrollView>
      </Animated.View>
      {regular ? null : (
        <View style={[styles.foot, { paddingHorizontal: margin, paddingBottom: Math.max(insets.bottom, SPACE.l) }]}>
          {/* The page's band above the button, as on every page: a long step faded out instead of being cut (review o2). */}
          <View
            pointerEvents="none"
            style={[
              styles.fade,
              { backgroundImage: `linear-gradient(to top, ${colors.bg}, ${withAlpha(colors.bg, 0)})` },
            ]}
          />
          {parts.action}
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

/**
 * A wide iPad (landscape, a 13" upright): "Deine Angaben" in a column of its own at the left, under the app's icon and name, and
 * the step beside it, so the page is filled across instead of a centred column between two empty margins. Both start at the top
 * and scroll as one page; only the step slides when it changes, the answers beside it stay and grow. The
 * welcome stands in the middle of the step's column, the left one still empty, so "Los geht's" leaves the words where they
 * were and the answers fill in beside them; with answers from Obsidian they stand there from the welcome on.
 */
export function WideFrame({ parts, welcome }: { parts: FrameParts; welcome: boolean }) {
  const { colors } = useTheme();
  const { margin, width } = useLayout();
  const insets = useSafeAreaInsets();
  const { side, step } = sideColumns(width, margin, SIDE_GAP);
  return (
    <KeyboardAvoidingView
      behavior="padding"
      style={[styles.flex, { backgroundColor: colors.bg, paddingTop: insets.top }]}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.wide,
          { paddingHorizontal: margin, paddingBottom: Math.max(insets.bottom, SPACE.xl) },
        ]}
      >
        <View style={[styles.sideColumn, { width: side }]}>
          {/* The answers from Obsidian on the welcome stand where they stay after it, under the same head. */}
          {welcome && !parts.summary ? null : (
            <View style={styles.identity}>
              <Image
                source={ICON}
                style={{ width: SIDE_ICON, height: SIDE_ICON, borderRadius: appIconRadius(SIDE_ICON) }}
                accessibilityIgnoresInvertColors
              />
              <Txt variant="section">Studium Autopilot</Txt>
            </View>
          )}
          {parts.summary}
        </View>
        <View style={[{ width: step }, welcome ? styles.centred : null]}>
          {parts.onBack ? (
            <View style={styles.barLine}>
              <BackButton onPress={parts.onBack} leading />
              {parts.progress}
            </View>
          ) : null}
          <Animated.View style={[styles.stepPage, parts.motion]}>
            <Step parts={parts} />
            <View style={styles.inline}>{parts.action}</View>
          </Animated.View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** The question and its choices. */
function Step({ parts }: { parts: FrameParts }) {
  return (
    <View style={styles.step}>
      {parts.title ? (
        <View accessibilityRole="header">
          <Txt variant="display">{parts.title}</Txt>
        </View>
      ) : null}
      {parts.body}
    </View>
  );
}

/** The chevron back; `leading`: its stroke on the column's edge, where the title starts, its target reaching into the margin. */
function BackButton({ onPress, leading }: { onPress: () => void; leading: boolean }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Zurück"
      hitSlop={4}
      style={[styles.back, leading ? styles.backLeading : null]}
    >
      <Icon name="chevron.backward" size={BACK_SIZE} color={colors.accentText} weight="semibold" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bar: { height: TAP, alignItems: "center" },
  barLine: { width: "100%", height: TAP, flexDirection: "row", alignItems: "center", gap: SPACE.xs },
  barEnd: { width: BACK_INSET },
  back: { width: TAP, height: TAP, alignItems: "center", justifyContent: "center" },
  backLeading: { marginLeft: -BACK_INSET },
  content: { paddingTop: SPACE.s, paddingBottom: SPACE.xl, flexGrow: 1 },
  column: { width: "100%", alignSelf: "center" },
  page: { flexGrow: 1, gap: SPACE.xl },
  stepPage: { gap: SPACE.xl },
  // The empty page between the answers and the step (and under it, for a step in the middle): none once the step needs the room.
  room: { flexGrow: 1, marginTop: -SPACE.xl },
  step: { gap: SPACE.l },
  inline: { alignItems: "flex-start" },
  foot: { paddingTop: SPACE.m },
  fade: { position: "absolute", left: 0, right: 0, bottom: "100%", height: SPACE.xl },
  wide: { flexGrow: 1, flexDirection: "row", gap: SIDE_GAP, paddingTop: 0 },
  centred: { justifyContent: "center" },
  sideColumn: { gap: SPACE.xl },
  identity: { height: TAP, flexDirection: "row", alignItems: "center", gap: SPACE.m },
});
