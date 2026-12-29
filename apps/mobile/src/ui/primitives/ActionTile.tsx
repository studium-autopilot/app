import type { SFSymbol } from "expo-symbols";
import { Pressable, StyleSheet } from "react-native";
import { Icon } from "./Icon";
import { Txt } from "./Text";
import { ICON } from "../tokens/iconSize";
import { PRESSED_OPACITY, RADIUS, SPACE } from "../tokens/theme";
import { useTheme } from "../tokens/useTheme";

export interface ActionTileProps {
  /** One short word: up to four share a phone's width. */
  label: string;
  icon: SFSymbol;
  onPress: () => void;
  /** The one action to take first, framed as `Button`'s `recommended`. */
  recommended?: boolean;
  accessibilityLabel?: string;
}

/** An action as symbol over word, for a row of them side by side, as iOS's contact card has them. */
export function ActionTile({ label, icon, onPress, recommended, accessibilityLabel }: ActionTileProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      style={({ pressed }) => [
        styles.tile,
        recommended
          ? { backgroundColor: colors.accentSoft, borderColor: colors.accentText }
          : { backgroundColor: colors.surface2, borderColor: colors.surface2 },
        pressed ? { opacity: PRESSED_OPACITY } : null,
      ]}
    >
      <Icon name={icon} size={ICON.row} color={colors.accentText} />
      <Txt variant="label" tone="accentText" hyphens={false}>
        {label}
      </Txt>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: {
    flex: 1,
    // Alone in its row it stays a button, not a bar across the page.
    maxWidth: 120,
    minHeight: 52,
    alignItems: "center",
    justifyContent: "center",
    gap: SPACE.xs,
    borderWidth: 1,
    borderRadius: RADIUS.control,
  },
});
