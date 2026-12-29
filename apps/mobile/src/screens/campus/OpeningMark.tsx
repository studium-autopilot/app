import { StyleSheet, View } from "react-native";
import { Icon, ICON, RADIUS, SPACE, Txt, useTheme, type RowState } from "../../ui";
import type { OpeningStatus } from "./openingStatus";

/**
 * When an office is open, at the end of its row's title line, so the times read down one column. Three strengths: green while
 * it is open, plain ink for later today, muted for another day. A receiver marks hours on the phone.
 */
export function OpeningMark({ status }: { status: OpeningStatus }) {
  const theme = useTheme();
  const { colors } = theme;
  const { state } = status;
  const now = state === "now";
  const fill = theme.tint(colors.good, "soft", colors.card);
  const ink = now ? theme.ink(colors.good, fill) : state === "today" ? colors.text : colors.muted;
  return (
    <View style={[styles.mark, now ? [styles.now, { backgroundColor: fill }] : null]}>
      {status.phone ? <Icon name="phone" size={ICON.inline} color={ink} /> : null}
      <Txt variant={now ? "label" : "small"} tabular hyphens={false} style={{ color: ink }}>
        {status.text}
      </Txt>
    </View>
  );
}

/** The same as a word of the row's meta line, for the accessibility text sizes, where the title needs its line. */
export function statusWord({ state, spoken }: OpeningStatus): RowState {
  return { label: spoken, tone: state === "now" ? "good" : state === "today" ? "ink" : "neutral" };
}

const styles = StyleSheet.create({
  mark: { flexDirection: "row", alignItems: "center", gap: SPACE.xs },
  now: { borderRadius: RADIUS.pill, paddingHorizontal: SPACE.s, paddingVertical: 2 },
});
