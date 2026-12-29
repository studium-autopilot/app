import { Pressable, StyleSheet } from "react-native";
import { Icon } from "./Icon";
import { ICON } from "../tokens/iconSize";
import { DISABLED_OPACITY, PRESSED_OPACITY, RADIUS } from "../tokens/theme";
import { useTheme } from "../tokens/useTheme";

/** − or + of a stepper (Heute lernen's study time, Darstellung › Größe): a 32 pt circle with a 44 pt touch area. */
export function StepButton({
  icon,
  label,
  disabled,
  color,
  onPress,
}: {
  icon: "minus" | "plus";
  label: string;
  disabled: boolean;
  /** On a page with a colour of its own. */
  color?: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.step,
        { borderColor: colors.borderStrong, opacity: disabled ? DISABLED_OPACITY : pressed ? PRESSED_OPACITY : 1 },
      ]}
    >
      <Icon name={icon} size={ICON.symbol} color={color ?? colors.accentText} weight="semibold" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  step: {
    width: 32,
    height: 32,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
});
