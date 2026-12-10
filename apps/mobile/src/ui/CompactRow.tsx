import { Pressable, StyleSheet, View } from "react-native";
import { Icon } from "./Icon";
import { Txt } from "./Text";
import { SPACE, TAP } from "./theme";
import { useLayout } from "./useLayout";
import { useTheme } from "./useTheme";

export interface CompactRowProps {
  title: string;
  /** What the thing does (~40 characters), or the problem instead. */
  detail?: string;
  /** The state as one word. */
  state?: string;
  /** `accent` when something waits for the student, `warn` on a problem. */
  stateTone?: "muted" | "accent" | "warn";
  onPress?: () => void;
  chevron?: boolean;
}

/**
 * Settings and connections: 44 pt, title, the state as one word and a chevron; the whole row opens the detail. At accessibility
 * text sizes the title wraps and the state moves under it, as in iOS Settings ("Studi… WS 2025/26" before).
 */
export function CompactRow({ title, detail, state, stateTone = "muted", onPress, chevron = true }: CompactRowProps) {
  const { colors } = useTheme();
  const { largeText, pad } = useLayout();
  const tone = stateTone === "accent" ? "accentText" : stateTone === "warn" ? "warn" : "muted";
  const stateView = state ? (
    <Txt variant="body" tone={tone} numberOfLines={largeText ? undefined : 1}>
      {state}
    </Txt>
  ) : null;
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? "button" : undefined}
      style={({ pressed }) => [styles.row, { paddingHorizontal: pad }, pressed ? { backgroundColor: colors.surface2 } : null]}
    >
      <View style={styles.body}>
        <Txt variant="title500" numberOfLines={largeText ? undefined : 1}>
          {title}
        </Txt>
        {detail ? (
          <Txt variant="meta" tone={stateTone === "warn" ? "warn" : "muted"}>
            {detail}
          </Txt>
        ) : null}
        {largeText ? stateView : null}
      </View>
      {largeText ? null : stateView}
      {onPress && chevron ? <Icon name="chevron.right" size={13} color={colors.faint} weight="semibold" /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: SPACE.s, minHeight: TAP, paddingVertical: 10 },
  body: { flex: 1, gap: 2 },
});
