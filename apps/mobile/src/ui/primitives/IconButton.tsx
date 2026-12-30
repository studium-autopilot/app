import type { SFSymbol } from "expo-symbols";
import { Pressable, StyleSheet } from "react-native";
import { Icon } from "./Icon";
import { ICON } from "../tokens/iconSize";
import { PRESSED_OPACITY, SPACE, TAP } from "../tokens/theme";
import { useTheme } from "../tokens/useTheme";

export interface IconButtonProps {
  icon: SFSymbol;
  /** What it does, and what it is set to: the symbol alone says neither to VoiceOver. */
  label: string;
  onPress: () => void;
  /** At the end of a line: the symbol, not its touch area, ends at the margin. */
  flush?: "trailing";
}

/** A symbol to press beside a field or a label, with a touch area of 44 pt. */
export function IconButton({ icon, label, onPress, flush }: IconButtonProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.button,
        flush ? styles.trailing : null,
        pressed ? { opacity: PRESSED_OPACITY } : null,
      ]}
    >
      <Icon name={icon} size={ICON.bar} color={colors.accentText} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { width: TAP, height: TAP, alignItems: "center", justifyContent: "center" },
  trailing: { marginRight: -SPACE.s },
});
