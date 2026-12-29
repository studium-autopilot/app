import type { SFSymbol } from "expo-symbols";
import { StyleSheet, View } from "react-native";
import { Icon } from "./Icon";
import { Txt } from "./Text";
import { ICON } from "../tokens/iconSize";
import { RADIUS, SPACE } from "../tokens/theme";
import { useTheme } from "../tokens/useTheme";

export interface StatusMarkProps {
  text: string;
  /** How much it should stand out: what holds now (green on its tint), what still comes today (ink), the rest (muted). */
  emphasis: "now" | "soon" | "later";
  symbol?: SFSymbol;
}

/** When something is on, at the end of a row's title line (`DenseRow`'s `aside`), so the marks of a list read down one column. */
export function StatusMark({ text, emphasis, symbol }: StatusMarkProps) {
  const theme = useTheme();
  const { colors } = theme;
  const now = emphasis === "now";
  const fill = theme.tint(colors.good, "soft", colors.card);
  const ink = now ? theme.ink(colors.good, fill) : emphasis === "soon" ? colors.text : colors.muted;
  return (
    <View style={[styles.mark, now ? [styles.now, { backgroundColor: fill }] : null]}>
      {symbol ? <Icon name={symbol} size={ICON.inline} color={ink} /> : null}
      <Txt variant={now ? "label" : "small"} tabular hyphens={false} style={{ color: ink }}>
        {text}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  mark: { flexDirection: "row", alignItems: "center", gap: SPACE.xs },
  now: { borderRadius: RADIUS.pill, paddingHorizontal: SPACE.s, paddingVertical: 2 },
});
