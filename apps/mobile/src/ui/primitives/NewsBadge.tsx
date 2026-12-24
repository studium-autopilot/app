import { StyleSheet, View } from "react-native";
import { RADIUS } from "../tokens/theme";
import { useTheme } from "../tokens/useTheme";
import { Txt } from "./Text";

/** The badge's padding at its sides. */
export const BADGE_PAD = 6;

/** How many as the badge writes them: more than two digits read as many. */
export const badgeText = (news: number): string => (news > 99 ? "99+" : String(news));

/** The badge's colours: the `info` tint and `info` on it, as "neu" is written everywhere. */
export function useNewsColours(): { fill: string; ink: string } {
  const { colors, tint, ink } = useTheme();
  const fill = tint(colors.info, "soft", colors.card);
  return { fill, ink: ink(colors.info, fill) };
}

/** "4" on the `info` tint after a label: what is new or waits inside. The label's own name for VoiceOver says it. */
export function NewsBadge({ news }: { news: number }) {
  const { fill, ink } = useNewsColours();
  return (
    <View style={[styles.badge, { backgroundColor: fill }]} accessible={false} aria-hidden>
      <Txt variant="meta" tabular style={[styles.number, { color: ink }]}>
        {badgeText(news)}
      </Txt>
    </View>
  );
}

/** Something new one step further in, where a number would count what the tap doesn't show. */
export function NewsDot() {
  const { colors } = useTheme();
  return <View style={[styles.dot, { backgroundColor: colors.info }]} aria-hidden />;
}

export const NEWS_DOT = 8;

const styles = StyleSheet.create({
  // A pill: half its height round, at any text size (`RADIUS.pill`).
  badge: { borderRadius: RADIUS.pill, paddingHorizontal: BADGE_PAD, minWidth: 20, alignItems: "center" },
  number: { fontWeight: "600" },
  dot: { width: NEWS_DOT, height: NEWS_DOT, borderRadius: RADIUS.pill },
});
