import { Pressable, StyleSheet } from "react-native";
import { Icon, ICON, TAP, useTheme } from "../../ui";

/** What a header button's 44 pt square reaches past its symbol on each side. */
export const CALENDAR_BUTTON_INSET = (TAP - ICON.bar) / 2;

export function CalendarHeaderIcon({
  name,
  label,
  onPress,
  color,
}: {
  name:
    | "chevron.left"
    | "chevron.right"
    | "line.3.horizontal.decrease.circle"
    | "line.3.horizontal.decrease.circle.fill";
  label: string;
  onPress: () => void;
  color?: string;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      style={styles.headerButton}
    >
      <Icon
        name={name}
        size={ICON.bar}
        color={color ?? colors.accentText}
        weight={name.startsWith("chevron") ? "semibold" : "regular"}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  headerButton: { width: TAP, height: TAP, alignItems: "center", justifyContent: "center" },
});
