import { StyleSheet, View } from "react-native";
import { RADIUS, SPACE, Txt, useTheme } from "../../ui";
import { Diamond } from "./JourneyMarks";
import { UNENTERED, type DiamondState } from "./journeyModel";

const KEY: readonly { state: DiamondState; label: string }[] = [
  { state: "done", label: "erledigt" },
  { state: "open", label: "kommt" },
  { state: "option", label: "freiwillig" },
  { state: "passed", label: "vorbei" },
  { state: "unentered", label: UNENTERED },
  { state: "missed", label: "verpasst" },
];

/**
 * What the path's looks mean, only those it shows (a visual says what it shows): the diamonds' states, and the amber of the
 * semesters the forecast adds past the regular study time (its rings, names, path and goal; review o2: not in the key).
 */
export function JourneyKey({ states, extra }: { states: readonly DiamondState[]; extra: boolean }) {
  const theme = useTheme();
  const { colors } = theme;
  const shown = KEY.filter((item) => states.includes(item.state));
  // One look alone needs no key, except the grey one: only the word says that a result is missing here, not that it was missed.
  const diamonds = shown.length >= 2 || states.includes("unentered") ? shown : [];
  if (!diamonds.length && !extra) return null;
  const spoken = [
    diamonds.length ? `Rauten: ${diamonds.map((item) => item.label).join(", ")}` : null,
    extra ? `Semester ${EXTRA_LABEL}` : null,
  ];
  return (
    <View style={styles.key} accessible accessibilityLabel={spoken.filter(Boolean).join("; ")}>
      {diamonds.map((item) => (
        <View key={item.state} style={styles.keyItem}>
          <Diamond state={item.state} />
          <Txt variant="small" tone="muted">
            {item.label}
          </Txt>
        </View>
      ))}
      {extra ? (
        <View style={styles.keyItem}>
          <View
            style={[
              styles.ring,
              { borderColor: colors.warn, backgroundColor: theme.tint(colors.warn, "chip", colors.card) },
            ]}
          />
          <Txt variant="small" tone="muted">
            {EXTRA_LABEL}
          </Txt>
        </View>
      ) : null}
    </View>
  );
}

const EXTRA_LABEL = "über der Regelstudienzeit";

const styles = StyleSheet.create({
  key: { flexDirection: "row", flexWrap: "wrap", columnGap: SPACE.m, rowGap: SPACE.xs },
  keyItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  ring: { width: 12, height: 12, borderRadius: RADIUS.pill, borderWidth: 2 },
});
