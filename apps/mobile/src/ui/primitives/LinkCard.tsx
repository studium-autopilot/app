import type { SFSymbol } from "expo-symbols";
import { Pressable, StyleSheet, View } from "react-native";
import { Icon } from "./Icon";
import { Txt } from "./Text";
import { ICON } from "../tokens/iconSize";
import { LINE_GAP, PRESSED_OPACITY, RADIUS, SPACE } from "../tokens/theme";
import { useTheme } from "../tokens/useTheme";

export interface LinkCardProps {
  name: string;
  /** Beside the symbol a line under the name; stacked only `accessibilityLabel` says it, a third of a phone has no room for it. */
  about?: string;
  symbol: SFSymbol;
  /** `beside`: symbol, then name and line (iPad); `stacked`: symbol over name, as on a home screen (phone). */
  layout: "beside" | "stacked";
  /** Used every day: a stacked card is larger, its symbol on the accent's fill. */
  lead?: boolean;
  onPress: () => void;
  accessibilityLabel: string;
  /** Where the tap leads ("Öffnet im Browser"). */
  accessibilityHint: string;
}

/** A link as a card of a `TileGrid`: a symbol for what it is and its name, never cut. */
export function LinkCard({
  name,
  about,
  symbol,
  layout,
  lead,
  onPress,
  accessibilityLabel,
  accessibilityHint,
}: LinkCardProps) {
  const { colors } = useTheme();
  const stacked = layout === "stacked";
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      style={({ pressed }) => [
        styles.card,
        stacked ? styles.stacked : styles.beside,
        stacked && lead ? styles.lead : null,
        { backgroundColor: colors.card, borderColor: colors.frame },
        pressed ? { opacity: PRESSED_OPACITY } : null,
      ]}
    >
      {!stacked ? (
        // A round tinted disc, as every link row's symbol (Einstellungen, Termine); squares are for dates and module codes.
        <View style={[styles.disc, { backgroundColor: colors.accentSoft }]}>
          <Icon name={symbol} size={ICON.symbol} color={colors.accentText} />
        </View>
      ) : lead ? (
        <View style={[styles.disc, styles.leadDisc, { backgroundColor: colors.accent }]}>
          <Icon name={symbol} size={ICON.bar} color={colors.onAccent} />
        </View>
      ) : (
        <Icon name={symbol} size={ICON.bar} color={colors.accentText} />
      )}
      {stacked ? (
        <View style={styles.name}>
          <Txt variant={lead ? "denseTitle" : "label"} center>
            {name}
          </Txt>
        </View>
      ) : (
        // The grid is sized so every word fits: lines break between words, none inside one.
        <View style={styles.text}>
          <Txt variant="denseTitle" hyphens={false}>
            {name}
          </Txt>
          {about ? (
            <Txt variant="meta" tone="muted" hyphens={false}>
              {about}
            </Txt>
          ) : null}
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    alignItems: "center",
    paddingVertical: SPACE.s,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: RADIUS.card,
  },
  // 8, not 12: the longest meta line (Alma's) stays on one line in an iPad's three-tile row.
  beside: { flexDirection: "row", gap: SPACE.s, minHeight: 56, paddingHorizontal: SPACE.s },
  stacked: { justifyContent: "center", gap: SPACE.xs + 2, minHeight: 76, paddingHorizontal: SPACE.xs },
  lead: { minHeight: 92 },
  disc: { width: 28, height: 28, borderRadius: RADIUS.pill, alignItems: "center", justifyContent: "center" },
  leadDisc: { width: 40, height: 40 },
  text: { flex: 1, minWidth: 0, gap: LINE_GAP },
  name: { alignSelf: "stretch" },
});
