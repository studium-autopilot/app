import { StyleSheet, View } from "react-native";
import { Txt } from "../primitives/Text";
import { RADIUS, SPACE } from "../tokens/theme";
import { useTheme } from "../tokens/useTheme";
import type { BoxStyle, StyleEntry } from "./weekLegend";

/**
 * The box styles of the week in one line, each as a small box drawn as the grid draws it, in grey: filled, outlined, dashed. In a
 * module's colour the filled sample read as a box of that module, "Vorlesung" as S100 (review 17.11.). Its place is the week
 * card's head on an iPad and the line under it on a phone, in sight with the week's first hours (review o2: the iPad had none,
 * the phone's sat under the grid, below the first screen).
 */
export function StyleLegend({ entries }: { entries: readonly StyleEntry[] }) {
  const { colors } = useTheme();
  if (!entries.length) return null;
  return (
    <View style={styles.legend} accessible accessibilityLabel={`Legende: ${entries.map((e) => e.label).join(", ")}`}>
      {entries.map(({ style, label }) => (
        <View key={style} style={styles.entry}>
          <StyleSample style={style} colour={colors.muted} />
          <Txt variant="small" tone="muted">
            {label}
          </Txt>
        </View>
      ))}
    </View>
  );
}

/**
 * One box style in small, as the grid draws a box: the legend's in grey; the session sheet's in the module's colour, so its kind
 * line shows the box that was tapped.
 */
export function StyleSample({ style, colour }: { style: BoxStyle; colour: string }) {
  const theme = useTheme();
  const dashed = style === "online" || style === "later";
  return (
    <View
      style={[
        styles.sample,
        {
          backgroundColor:
            style === "later" ? "transparent" : theme.tint(colour, style === "filled" ? "lecture" : "outlined"),
          borderColor: style === "filled" ? "transparent" : style === "outlined" ? theme.edgeColour(colour) : colour,
          borderLeftColor: colour,
          borderStyle: dashed ? "dashed" : "solid",
          borderWidth: style === "filled" ? 0 : 1,
          // iOS draws a dashed edge only when all four sides match, as in the grid.
          borderLeftWidth: dashed ? 1 : 3,
        },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  // The spacing of the semester strip's legend above it.
  legend: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: SPACE.m, rowGap: SPACE.xs },
  entry: { flexDirection: "row", alignItems: "center", gap: SPACE.xs },
  sample: { width: 16, height: 11, borderRadius: RADIUS.mark },
});
