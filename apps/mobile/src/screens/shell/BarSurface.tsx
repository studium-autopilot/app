import { StyleSheet, View } from "react-native";
import { RADIUS, useTheme } from "../../ui";
import { floatSurface } from "./floatLook";

/** What the bar stands on; on iOS the system's glass (`BarSurface.ios.tsx`). */
export function BarSurface() {
  const theme = useTheme();
  return (
    <View
      style={[styles.surface, { backgroundColor: floatSurface(theme), borderColor: theme.colors.border }]}
      pointerEvents="none"
    />
  );
}

const styles = StyleSheet.create({
  surface: { ...StyleSheet.absoluteFill, borderRadius: RADIUS.pill, borderWidth: StyleSheet.hairlineWidth },
});
