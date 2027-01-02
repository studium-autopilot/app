import { StyleSheet, View } from "react-native";
import { useTheme } from "../tokens/useTheme";
import { RADIUS } from "../tokens/radius";

/**
 * A requirement counted in equal slots ("24 ECTS" = four 6-ECTS modules) as a row of rings, as in Obsidian's "○○○○": a passed
 * one filled `good`, an open one an empty ring. What filled them goes into the accessibility label.
 */
export function SlotMeter({
  slots,
  accessibilityLabel,
}: {
  slots: readonly (string | null)[];
  accessibilityLabel: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.row} accessible accessibilityLabel={accessibilityLabel}>
      {slots.map((label, index) => (
        <View
          key={index}
          style={[
            styles.slot,
            label === null
              ? { borderColor: colors.borderStrong }
              : { borderColor: colors.good, backgroundColor: colors.good },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  // Many slots go on in further rows: 59 ECTS with a 1-ECTS module among them are 59.
  row: { flexDirection: "row", flexWrap: "wrap", flexShrink: 1, gap: 6 },
  slot: { width: 14, height: 14, borderRadius: RADIUS.pill, borderWidth: 1.5 },
});
