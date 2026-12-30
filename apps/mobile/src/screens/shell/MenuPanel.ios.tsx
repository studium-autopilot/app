import { Host, Spacer, VStack } from "@expo/ui/swift-ui";
import { background, frame as size, glassEffect, shapes } from "@expo/ui/swift-ui/modifiers";
import { useEffect, useRef, useState, type ComponentRef, type ReactElement } from "react";
import { AccessibilityInfo, Animated, Easing, Platform, ScrollView, StyleSheet, View } from "react-native";
import { RADIUS, useTheme } from "../../ui";
import { floatShadow } from "./floatLook";
import { GLASS, glassTint } from "./glass";
import { drawnRows, hidesRows, type DrawnList, type RowSpan } from "./menuHeight";
import type { MenuFrame } from "./menuPlacement";
import { unfoldOffset } from "./menuUnfold";
import { usePanelHeight } from "./usePanelHeight";

/** Rounded as iPadOS 26 rounds a popover; the open page's highlight inside follows it (`concentric`). */
const PANEL_RADIUS = RADIUS.menu;
/** Opening: a popover's short growth out of its button, from this share of its size. */
const OPEN_MS = 220;
const OPEN_SCALE = 0.86;
/**
 * The longest the panel waits, unseen, for its rows as drawn before it grows on the estimate. The first open at a width and
 * text size starts on the estimate, and its height stepped to the rows as drawn about two frames later, while it grew (704 to
 * 719 pt at AX3, review 21.11.); the rows are drawn within those frames, long before this.
 */
const DRAWN_MS = 100;
/**
 * Whether a new height is moved to: only where SwiftUI moves the rows with it. The web's stand-ins (the Windows app) set the rows
 * at once, and a panel growing round rows already moved would only uncover them late.
 */
const MOVES = Platform.OS === "ios";

/**
 * The iPad's ≡ list: a glass panel at the frame `place` gives for the list's rows (`rows`, as drawn or, until `drawn`,
 * estimated), over the page, with ≡'s tint and a soft shadow. The rows are fitted to the list's height as its scroll view
 * measures it (`fitRows`), so the glass ends under the last row, and a list taller than the room scrolls inside a panel that
 * ends halfway through a line of text and flashes its scroll indicator once it has grown (D120). It grows out of ≡'s corner as
 * a popover does, once its rows are drawn, and only fades in under Reduce Motion. Unfolding the modules where they would lie
 * under its foot scrolls the Module row to its top (`unfoldOffset`). Any touch beside it closes it and goes no further, as
 * beside a popover. VoiceOver starts in the list, on its first row (see the focus below). Once grown, a new height (the modules
 * unfolded or folded) is grown or shrunk to from its bottom, as the list moves its rows (`usePanelHeight`); under Reduce Motion it
 * comes at once, with the rows.
 */
export function MenuPanel({
  place,
  rows,
  drawn,
  line,
  unfold,
  onClose,
  reduceMotion,
  children,
}: {
  place: (rows: readonly RowSpan[]) => MenuFrame;
  rows: readonly RowSpan[];
  /** Whether `rows` are the rows as drawn, not the estimate. */
  drawn: boolean;
  /** A line of the rows' text. */
  line: number;
  /** The "Module" row, its index in `rows`, and whether its modules show; null without modules. */
  unfold: { row: number; open: boolean } | null;
  onClose: () => void;
  reduceMotion: boolean;
  children: ReactElement;
}) {
  const theme = useTheme();
  const { colors, scheme } = theme;
  const [measured, setMeasured] = useState<DrawnList | null>(null);
  const [shown] = useState(() => new Animated.Value(0));
  const [grown, setGrown] = useState(false);
  const list = useRef<ComponentRef<typeof View>>(null);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  // It grows once its rows are drawn, or after DRAWN_MS on the estimate, so a first open's step to the rows as drawn happens
  // while it is still unseen; once started it stays so, whatever the rows do next (unfolding the modules redraws them).
  const [ready, setReady] = useState(drawn);
  if (drawn && !ready) setReady(true);
  useEffect(() => {
    if (ready) return;
    const wait = setTimeout(() => setReady(true), DRAWN_MS);
    return () => clearTimeout(wait);
  }, [ready]);
  useEffect(() => {
    if (!ready) return;
    const opening = Animated.timing(shown, {
      toValue: 1,
      duration: OPEN_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    opening.start(({ finished }) => {
      // Closed before it had grown: nothing to set or focus on a panel that is gone.
      if (!finished) return;
      setGrown(true);
      // Focus stayed on ≡, the last element of the open layer, and a VoiceOver user met the list from its end. The rows are
      // SwiftUI views inside one Host, out of React Native's reach, and @expo/ui 58 has no accessibility-focus modifier
      // (`accessibilityFocused` needs a FocusState binding it doesn't offer). So the event goes to the plain view around the
      // Host: not an accessibility element itself, so UIKit's layout-changed notification sends VoiceOver to the first element
      // inside it, the Heute row.
      if (list.current) AccessibilityInfo.sendAccessibilityEvent(list.current, "focus");
    });
    return () => opening.stop();
  }, [ready, shown]);
  const fitted = drawnRows(rows, measured);
  const frame = place(fitted);
  const height = usePanelHeight(frame.height, MOVES && grown && !reduceMotion, measured?.rows === rows.length);
  const scrolls = hidesRows(fitted, frame.height);
  // With the half line at the foot, the second sign that more follows: the indicator shows for a moment once the panel has grown
  // (while it grows it would flash on a moving panel), and again should unfolding the modules make the list scroll.
  useEffect(() => {
    if (grown && scrolls) scroll.current?.flashScrollIndicators();
  }, [grown, scrolls]);
  // The modules just unfolded: noted with the list's height as it was, and scrolled to (`unfoldOffset`) once the list as drawn
  // has grown by them, so the scroll never runs past the folded list's end. Folding them again forgets it.
  const offset = useRef(0);
  const moduleRow = unfold?.row ?? null;
  const open = unfold?.open ?? false;
  const [wasOpen, setWasOpen] = useState(open);
  const [unfoldedFrom, setUnfoldedFrom] = useState<number | null>(null);
  if (open !== wasOpen) {
    setWasOpen(open);
    setUnfoldedFrom(open ? (measured?.height ?? 0) : null);
  }
  useEffect(() => {
    if (unfoldedFrom === null || moduleRow === null || !drawn || measured === null || measured.height === unfoldedFrom)
      return;
    setUnfoldedFrom(null);
    const to = unfoldOffset(rows, moduleRow, line, { offset: offset.current, height: frame.height });
    if (to !== null) scroll.current?.scrollTo({ y: to, animated: !reduceMotion });
  }, [unfoldedFrom, moduleRow, drawn, measured, rows, line, frame.height, reduceMotion]);
  const grow = reduceMotion ? [] : [{ scale: shown.interpolate({ inputRange: [0, 1], outputRange: [OPEN_SCALE, 1] }) }];
  const glass = GLASS
    ? glassEffect({
        glass: { variant: "regular", tint: glassTint(theme) },
        shape: "roundedRectangle",
        cornerRadius: PANEL_RADIUS,
      })
    : background({ type: "material", material: "regular" }, shapes.roundedRectangle({ cornerRadius: PANEL_RADIUS }));
  // As ≡'s, lifted higher.
  const shadow = floatShadow(theme, "panel");
  const closeOnTouch = () => {
    onClose();
    return true;
  };
  return (
    <>
      <View
        style={StyleSheet.absoluteFill}
        onStartShouldSetResponder={closeOnTouch}
        accessible={false}
        importantForAccessibility="no"
      />
      {/* Two views: the height runs on the JS driver, the opening's scale and fade on the native one, which can't share a view. */}
      <Animated.View style={[styles.panel, { right: frame.right, bottom: frame.bottom, width: frame.width, height }]}>
        <Animated.View style={[styles.look, { opacity: shown, transform: grow, boxShadow: shadow }]}>
          <View style={styles.clip}>
            {/* The glass fills the panel at every height it passes through while it grows or shrinks. */}
            <Host colorScheme={scheme} style={StyleSheet.absoluteFill}>
              <VStack modifiers={[size({ maxWidth: Infinity, maxHeight: Infinity }), glass]}>
                <Spacer />
              </VStack>
            </Host>
            <ScrollView
              ref={scroll}
              alwaysBounceVertical={false}
              onContentSizeChange={(_, list) => list > 0 && setMeasured({ height: list, rows: rows.length })}
              onScroll={(event) => {
                offset.current = event.nativeEvent.contentOffset.y;
              }}
              scrollEventThrottle={16}
            >
              <View ref={list} collapsable={false} style={grown && styles.placed}>
                <Host matchContents={{ vertical: true }} colorScheme={scheme} seedColor={colors.accentText}>
                  {children}
                </Host>
              </View>
            </ScrollView>
          </View>
        </Animated.View>
      </Animated.View>
    </>
  );
}

const styles = StyleSheet.create({
  panel: { position: "absolute" },
  // The rows' places for VoiceOver and Voice Control: SwiftUI notes them as it is laid out, at the scale the panel opens from, and
  // misses the scale's end, which is no layout; "Heute" was reported a row and a half too low. This layout once the panel has
  // grown moves the rows up a point and down again, so nothing moves on screen.
  placed: { marginTop: -1, paddingTop: 1 },
  look: { flex: 1, borderRadius: PANEL_RADIUS, transformOrigin: "bottom right" },
  // Clipped to the panel's corner, so rows scrolled under it don't show past the glass; the shadow stays outside the clip.
  clip: { flex: 1, borderRadius: PANEL_RADIUS, overflow: "hidden" },
});
