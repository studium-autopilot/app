import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Txt } from "./Text";
import { SPACE } from "./theme";

/**
 * An area's head on a long page (design.md, Levels of a page): the serif at the `area` size, starting at the margin where the
 * cards begin, with what belongs to the whole area at its end (a count, "Aktualisieren", "+").
 */
export function AreaHead({ children, end }: { children: string; end?: ReactNode }) {
  return (
    <View style={styles.line} accessibilityRole="header">
      <Txt variant="area" style={styles.flex}>
        {children}
      </Txt>
      {end}
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: "row", alignItems: "baseline", gap: SPACE.m },
  flex: { flex: 1 },
});
