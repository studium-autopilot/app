import { StyleSheet, View } from "react-native";
import { Txt } from "../primitives/Text";
import { RADIUS } from "../tokens/radius";
import { useTheme } from "../tokens/useTheme";

/** A day's number in every zoom: today's in a filled circle, so it is found first wherever the student is. */
export function DayNumber({
  label,
  today,
  selected,
  quiet,
  large,
}: {
  label: string;
  today: boolean;
  selected?: boolean;
  /** Another month's day, or a weekend's. */
  quiet?: boolean;
  /** A week's head on an iPad. */
  large?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View style={[large ? styles.large : styles.number, today ? { backgroundColor: colors.accentText } : null]}>
      <Txt
        variant={large ? "area" : "denseTitle"}
        weight={large ? undefined : today || selected ? "semibold" : "regular"}
        tabular
        style={{ color: today ? colors.bg : quiet ? colors.faint : colors.text }}
      >
        {label}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  number: {
    minWidth: 26,
    minHeight: 24,
    paddingHorizontal: 3,
    borderRadius: RADIUS.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  large: {
    minWidth: 38,
    minHeight: 34,
    paddingHorizontal: 5,
    borderRadius: RADIUS.pill,
    alignItems: "center",
    justifyContent: "center",
  },
});
