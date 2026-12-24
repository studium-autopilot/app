import { Pressable, StyleSheet, View } from "react-native";
import { Txt } from "../primitives/Text";
import { displayWidth } from "../text/textWidth";
import { RADIUS } from "../tokens/radius";
import { SPACE, TAP } from "../tokens/theme";
import { useTheme } from "../tokens/useTheme";
import type { TabTitle } from "./tabHead";

/** What two titles take of a line at the title's `size`. */
export const pairWidth = (titles: readonly TabTitle[], size: number) =>
  titles.reduce((sum, { label }) => sum + displayWidth(label, size), SPACE.l * (titles.length - 1));

/**
 * The two pages of one tab on the title's line, the open one in ink over a rule, the other quiet; a tap turns to it. Below each
 * other where they don't fit (large text).
 */
export function TitlePair({
  titles,
  line,
  stacked,
}: {
  titles: readonly TabTitle[];
  /** A title's height, the head's line. */
  line: number;
  stacked: boolean;
}) {
  const { colors } = useTheme();
  const slop = { top: (TAP - line) / 2, bottom: (TAP - line) / 2, left: SPACE.s, right: SPACE.s };
  return (
    <View style={stacked ? styles.stacked : styles.row}>
      {titles.map(({ label, open, onPress }) => (
        <Pressable
          key={label}
          onPress={open ? undefined : onPress}
          accessibilityRole={open ? "header" : "button"}
          accessibilityLabel={label}
          hitSlop={line < TAP && !stacked ? slop : undefined}
          style={[styles.title, { minHeight: line }]}
        >
          <Txt variant="title" tone={open ? "text" : "muted"} hyphens={false}>
            {label}
          </Txt>
          {open ? <View style={[styles.rule, { backgroundColor: colors.accentText }]} /> : null}
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: SPACE.l },
  stacked: { alignItems: "flex-start", gap: SPACE.xs },
  title: { justifyContent: "center" },
  // In the gap under the head, so the pair takes no height a single title doesn't.
  rule: { position: "absolute", left: 0, right: 0, bottom: -2, height: 2, borderRadius: RADIUS.pill },
});
