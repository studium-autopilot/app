import type { ReactNode } from "react";
import {
  Animated,
  Image,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import APP_ICON from "../../../../assets/icon.png";
import {
  appIconRadius,
  Button,
  displayLineHeight,
  Icon,
  ICON,
  RADIUS,
  SPACE,
  TAP,
  Txt,
  useLayout,
  useTheme,
  withAlpha,
} from "../../../ui";
import { PageMovesContext, useFollow } from "./useFollow";

/** The page's side margins: a phone's, the narrowest phone's, an iPad's. */
export const PAGE = { margin: 20, narrow: 16, regular: 48 } as const;
const NARROW = 360;
/** The question's size: one step over a page's title, on every page of the first start. */
export const QUESTION = { phone: 34, regular: 46 } as const;
const MARK = 28;

export interface PageAction {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
}

/** The first start's title, the same on every page and on the arrival. */
export function Question({ children }: { children: string }) {
  const { regular } = useLayout();
  const size = regular ? QUESTION.regular : QUESTION.phone;
  return (
    <Txt variant="display" hyphens={false} style={{ fontSize: size, lineHeight: displayLineHeight(size) - 2 }}>
      {children}
    </Txt>
  );
}

/** How far in from the edges the column of a page `most` wide stands. */
export function usePageColumn(most: number): { side: number; top: number } {
  const { width } = useWindowDimensions();
  const { regular, side } = useLayout();
  const margin = Math.max(regular ? PAGE.regular : width < NARROW ? PAGE.narrow : PAGE.margin, side);
  return { side: Math.max(margin, (width - most) / 2), top: regular ? 56 : SPACE.m };
}

export function Wordmark() {
  return (
    <View style={styles.wordmark}>
      <Image
        source={APP_ICON}
        style={{ width: MARK, height: MARK, borderRadius: appIconRadius(MARK) }}
        accessibilityIgnoresInvertColors
      />
      <Txt variant="section">Studium Autopilot</Txt>
    </View>
  );
}

/**
 * The one page of the first start: a slim row (the way back, how far along, what may be left for later), the question, what it
 * asks, the button. The page scrolls as a whole and only when it has to; the row and the button stay, and what passes under them
 * fades out. Nothing else is ever pinned.
 */
export function PageShell({
  pageKey,
  most,
  onBack,
  progress,
  skip,
  title,
  lift = false,
  motion,
  action,
  children,
}: {
  pageKey: string;
  /** The column's widest. */
  most: number;
  onBack: (() => void) | null;
  /** How far along; the word mark stands here on the welcome. */
  progress: ReactNode;
  skip?: PageAction | null;
  title: string;
  /** What is typed here finds things under it: the field goes to the page's top. */
  lift?: boolean;
  motion: Animated.WithAnimatedValue<StyleProp<ViewStyle>>;
  action: PageAction;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { side, top } = usePageColumn(most);
  const { page, heading, moves } = useFollow(lift);
  const fade = (to: "top" | "bottom") => ({
    backgroundImage: `linear-gradient(to ${to}, ${colors.bg}, ${withAlpha(colors.bg, 0)})`,
  });
  return (
    <KeyboardAvoidingView behavior="padding" style={[styles.flex, { backgroundColor: colors.bg }]}>
      <View style={{ paddingTop: insets.top + SPACE.xs, paddingHorizontal: side }}>
        <View style={styles.bar}>
          {onBack ? (
            <Pressable
              onPress={onBack}
              accessibilityRole="button"
              accessibilityLabel="Zurück"
              hitSlop={6}
              style={styles.back}
            >
              <Icon name="chevron.backward" size={ICON.bar} color={colors.accentText} weight="semibold" />
            </Pressable>
          ) : null}
          {progress}
          {skip ? (
            <View style={styles.skip}>
              <Button label={skip.label} variant="quiet" disabled={skip.disabled ?? false} onPress={skip.onPress} />
            </View>
          ) : null}
        </View>
      </View>
      {/* A page of its own per step: the next one starts at its top, not where the student scrolled to their programme. */}
      <View style={styles.flex}>
        <ScrollView
          key={pageKey}
          {...page}
          style={styles.flex}
          alwaysBounceVertical={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: side, paddingTop: top, paddingBottom: SPACE.xxl }}
        >
          <PageMovesContext.Provider value={moves}>
            <Animated.View style={[styles.step, motion]}>
              <View ref={heading} collapsable={false} accessibilityRole="header">
                <Question>{title}</Question>
              </View>
              {children}
            </Animated.View>
          </PageMovesContext.Provider>
        </ScrollView>
        {/* Inside the page's own box: iOS draws none of a gradient that hangs out of its parent. */}
        <View pointerEvents="none" style={[styles.fadeTop, fade("bottom")]} />
        <View pointerEvents="none" style={[styles.fadeBottom, fade("top")]} />
      </View>
      <View style={{ paddingHorizontal: side, paddingTop: SPACE.s, paddingBottom: Math.max(insets.bottom, SPACE.l) }}>
        <Button variant="main" wide style={styles.button} {...action} />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bar: { flexDirection: "row", alignItems: "center", minHeight: TAP, gap: SPACE.s },
  back: { width: TAP, height: TAP, justifyContent: "center" },
  // The margin here, not the button's own `flush`: that makes this box narrower than the word, which then broke in two on iOS.
  skip: { marginLeft: "auto", marginRight: -SPACE.s },
  fadeTop: { position: "absolute", left: 0, right: 0, top: 0, height: SPACE.l },
  fadeBottom: { position: "absolute", left: 0, right: 0, bottom: 0, height: SPACE.xl },
  step: { gap: SPACE.xl },
  button: { minHeight: 52, borderRadius: RADIUS.card },
  wordmark: { flexDirection: "row", alignItems: "center", gap: SPACE.m },
});
