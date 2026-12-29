import { StyleSheet, View } from "react-native";
import { useTheme } from "../tokens/useTheme";

/** As wide as a deadline chip's frame: a line that reads as a mark, not a hairline. */
const WIDTH = 1.5;

/**
 * The ring round a chosen segment or chip (`theme.selectionRing`), in both colour sets.
 * It lies over the control's edge, `over` being the control's own border width, so choosing never changes a control's size or
 * moves its label (switching never moves the control). `color`: the control has a colour of its own (`PageColours`).
 */
export function SelectionRing({ radius, over = 0, color }: { radius: number; over?: number; color?: string }) {
  const { selectionRing } = useTheme();
  return (
    <View
      pointerEvents="none"
      style={[
        styles.ring,
        {
          top: -over,
          right: -over,
          bottom: -over,
          left: -over,
          borderRadius: radius,
          borderColor: color ?? selectionRing,
        },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  ring: { position: "absolute", borderWidth: WIDTH },
});
