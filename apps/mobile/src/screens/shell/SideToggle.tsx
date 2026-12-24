import { Pressable, StyleSheet } from "react-native";
import { Icon, ICON, RADIUS, SPACE, useTheme } from "../../ui";
import { useNavColours } from "./NavParts";

/** At the sidebar's top: between every page with its name and the narrow one. */
export function SideToggle({ wide, onPress }: { wide: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const { hover } = useNavColours();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={wide ? "Schmale Seitenleiste" : "Breite Seitenleiste"}
      hitSlop={SPACE.xs}
      style={({ hovered }: { hovered?: boolean; pressed: boolean }) => [
        styles.toggle,
        hovered ? { backgroundColor: hover } : null,
      ]}
    >
      <Icon name="sidebar.left" size={ICON.bar} color={colors.muted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  toggle: { width: 36, height: 36, borderRadius: RADIUS.control, alignItems: "center", justifyContent: "center" },
});
