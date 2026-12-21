import { StyleSheet, View, type ViewStyle } from "react-native";
import { Txt } from "../primitives/Text";
import { RADIUS, SPACE, type Theme } from "../tokens/theme";
import { useTheme } from "../tokens/useTheme";

/** How a cell of `SemesterColumns` reads: by the state of what it stands for, or a dashed gap of the plan. */
export type CellLook = "done" | "running" | "failed" | "planned" | "suggested" | "open" | "extra";

export function lookStyle(theme: Theme, look: CellLook): ViewStyle {
  const { colors } = theme;
  switch (look) {
    // Brightness first (Philip's 3:1): done takes the strong mark's thick edge and frame, running and failed the middle mark's
    // frame (failed with the thick edge too), planned a hairline, open a dashed one; the tint behind the code only adds the hue.
    case "done":
      return {
        backgroundColor: theme.tint(colors.good, "soft", colors.card),
        borderColor: theme.marks.good,
        borderWidth: 1.5,
        borderLeftWidth: 5,
      };
    case "running":
      return {
        backgroundColor: theme.tint(colors.info, "soft", colors.card),
        borderColor: theme.marks.info,
        borderWidth: 1.5,
      };
    case "failed":
      return {
        backgroundColor: theme.tint(colors.bad, "soft", colors.card),
        borderColor: theme.marks.bad,
        borderWidth: 1.5,
        borderLeftWidth: 5,
      };
    case "planned":
      return { backgroundColor: colors.card, borderColor: colors.borderStrong };
    case "extra":
      return { backgroundColor: colors.surface2, borderColor: colors.border };
    case "suggested":
    case "open":
      return { backgroundColor: "transparent", borderColor: colors.borderStrong, borderStyle: "dashed" };
  }
}

/** The legend of a grid: each look it shows as a small cell of the same shape, with its word. */
export function CellLegend({ items }: { items: readonly { look: CellLook; label: string }[] }) {
  const theme = useTheme();
  return (
    <View style={styles.legend}>
      {items.map((item) => (
        <View key={item.look} style={styles.legendItem}>
          <View style={[styles.swatch, lookStyle(theme, item.look)]} />
          <Txt variant="small" tone="muted">
            {item.label}
          </Txt>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  legend: { flexDirection: "row", flexWrap: "wrap", columnGap: SPACE.m, rowGap: SPACE.xs },
  legendItem: { flexDirection: "row", alignItems: "center", gap: SPACE.xs },
  swatch: { width: 16, height: 11, borderRadius: RADIUS.cell, borderWidth: 1 },
});
