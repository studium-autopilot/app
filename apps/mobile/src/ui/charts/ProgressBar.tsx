import { StyleSheet, View } from "react-native";
import { useTheme } from "../tokens/useTheme";

/** A thin bar for shares (ECTS, plan progress); the fill in the progress colour unless a colour is given. */
export function ProgressBar({ share, color, height = 6 }: { share: number; color?: string; height?: number }) {
  const { colors } = useTheme();
  const width = `${Math.round(Math.max(0, Math.min(1, share)) * 100)}%` as const;
  return (
    <View
      style={[
        styles.track,
        { height, borderRadius: height / 2, backgroundColor: colors.track, borderColor: colors.trackBorder },
      ]}
    >
      <View style={{ width, height: "100%", borderRadius: height / 2, backgroundColor: color ?? colors.progress }} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { overflow: "hidden", marginTop: 4, borderWidth: StyleSheet.hairlineWidth },
});
