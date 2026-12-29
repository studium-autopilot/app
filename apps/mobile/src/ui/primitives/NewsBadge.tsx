import { StyleSheet, View } from "react-native";
import { RADIUS } from "../tokens/theme";
import { useTheme } from "../tokens/useTheme";
import { Txt } from "./Text";

/** The badge's padding at its sides. */
export const BADGE_PAD = 6;

/** "4" on the `info` tint after a label, as "neu" is written everywhere: what is new inside. The label's own name for VoiceOver says it. */
export function NewsBadge({ news }: { news: number }) {
  const { colors, tint, ink } = useTheme();
  const fill = tint(colors.info, "soft", colors.card);
  return (
    <View style={[styles.badge, { backgroundColor: fill }]} accessible={false} aria-hidden>
      <Txt variant="meta" tabular style={[styles.number, { color: ink(colors.info, fill) }]}>
        {news > 99 ? "99+" : String(news)}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  // A pill: half its height round, at any text size (`RADIUS.pill`).
  badge: { borderRadius: RADIUS.pill, paddingHorizontal: BADGE_PAD, minWidth: 20, alignItems: "center" },
  number: { fontWeight: "600" },
});
