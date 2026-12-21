import { StyleSheet, View } from "react-native";
import { useTheme } from "../tokens/useTheme";

export interface SegmentBarProps {
  /** Parts of one whole, left to right, each as wide as its share; `edge`: a 1 pt frame (a part told apart by its edge). */
  segments: readonly { value: number; color: string; edge?: string }[];
  height?: number;
}

/**
 * One bar split into parts (cards by how well they sit), a hairline of the card between them, inside a hairline edge so a bar of
 * only the faintest part (a deck of new cards) still shows its length; empty: just the track.
 */
export function SegmentBar({ segments, height = 10 }: SegmentBarProps) {
  const { colors } = useTheme();
  const shown = segments.filter((s) => s.value > 0);
  return (
    <View
      style={[
        styles.track,
        {
          height,
          borderRadius: height / 2,
          backgroundColor: shown.length ? colors.card : colors.track,
          borderColor: colors.trackBorder,
        },
      ]}
    >
      {shown.map((s, i) => (
        <View
          key={i}
          style={[
            { flex: s.value, backgroundColor: s.color, marginLeft: i ? 1.5 : 0 },
            s.edge ? { borderWidth: 1, borderColor: s.edge, borderRadius: height / 2 } : null,
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: "row", overflow: "hidden", borderWidth: StyleSheet.hairlineWidth },
});
