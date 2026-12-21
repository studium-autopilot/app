import type { SFSymbol } from "expo-symbols";
import { StyleSheet, View } from "react-native";
import { Icon } from "./Icon";
import { ICON } from "../tokens/iconSize";
import type { Tone } from "../text/labels";
import { Txt } from "./Text";
import { RADIUS } from "../tokens/theme";
import { useTheme } from "../tokens/useTheme";

/** A state as a small round pill with a leading dot, or a symbol where the state has one ("inoffiziell" its ⓘ). At most two per row. */
export function Pill({ label, tone = "neutral", symbol }: { label: string; tone?: Tone; symbol?: SFSymbol }) {
  const theme = useTheme();
  const { colors } = theme;
  const colour = tone === "neutral" ? colors.muted : tone === "accent" ? colors.accentText : colors[tone];
  return (
    <View
      style={[
        styles.pill,
        {
          backgroundColor: theme.tint(colour, "soft", colors.card),
          borderColor: tone === "accent" ? colour : theme.tint(colour, "chip", colors.card),
        },
      ]}
    >
      {symbol ? (
        <Icon name={symbol} size={ICON.inline} color={colour} />
      ) : (
        <View style={[styles.dot, { backgroundColor: colour }]} />
      )}
      <Txt variant="small" tone="text" numberOfLines={1}>
        {label}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
    borderWidth: StyleSheet.hairlineWidth,
    alignSelf: "flex-start",
  },
  dot: { width: 6, height: 6, borderRadius: RADIUS.pill },
});
