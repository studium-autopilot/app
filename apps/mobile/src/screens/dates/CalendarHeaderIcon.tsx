import { Pressable, StyleSheet } from "react-native";
import { Icon, ICON, TAP, useTheme } from "../../ui";

/** What a header button's 44 pt square reaches past its symbol on each side. */
export const CALENDAR_BUTTON_INSET = (TAP - ICON.bar) / 2;

export function CalendarHeaderIcon({
  name,
  label,
  onPress,
}: {
  name: "chevron.left" | "chevron.right";
  label: string;
  onPress: () => void;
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
      <Icon name={name} size={ICON.bar} color={colors.accentText} weight="semibold" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  headerButton: { width: TAP, height: TAP, alignItems: "center", justifyContent: "center" },
});
