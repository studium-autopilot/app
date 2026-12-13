import { StyleSheet, View } from "react-native";
import { Txt } from "./Text";
import { RADIUS } from "./radius";
import { SPACE } from "./theme";

/** The module colour as a swatch with the code next to it (week grid legend, study plan, decks). */
export function ModuleTag({ code, color, label, fixed }: { code: string; color: string; label?: string; fixed?: boolean }) {
  return (
    <View style={[styles.tag, fixed ? styles.fixed : null]}>
      <Swatch color={color} />
      <Txt variant="label" tone="text" tabular>
        {code}
      </Txt>
      {label ? (
        <Txt variant="small" tone="muted" numberOfLines={1} style={styles.label}>
          {label}
        </Txt>
      ) : null}
    </View>
  );
}

/** The legend's shape: a rounded box with the 3 pt edge, as the week grid draws a lecture. */
export function Swatch({ color, size = 12 }: { color: string; size?: number }) {
  return <View style={[styles.swatch, { width: size, height: size, backgroundColor: color }]} />;
}

const styles = StyleSheet.create({
  tag: { flexDirection: "row", alignItems: "center", gap: SPACE.xs },
  /** As a row's leading element: the same width in every row, so titles line up. */
  fixed: { width: 58, flexShrink: 0 },
  swatch: { borderRadius: RADIUS.cell },
  label: { flexShrink: 1 },
});
