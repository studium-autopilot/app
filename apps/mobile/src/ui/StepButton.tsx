import { Pressable, StyleSheet } from "react-native";
import { Icon } from "./Icon";
import { RADIUS } from "./theme";
import { useTheme } from "./useTheme";

/** − or + of a stepper (Heute lernen's study time, Darstellung › Größe): a 32 pt circle with a 44 pt touch area. */
export function StepButton({ icon, label, disabled, onPress }: { icon: "minus" | "plus"; label: string; disabled: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.step, { borderColor: colors.borderStrong, opacity: disabled ? 0.35 : pressed ? 0.6 : 1 }]}
    >
      <Icon name={icon} size={14} color={colors.accentText} weight="semibold" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  step: { width: 32, height: 32, borderRadius: RADIUS.pill, borderWidth: 1, alignItems: "center", justifyContent: "center" },
});
