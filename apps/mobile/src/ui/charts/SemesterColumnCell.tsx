import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { cellText } from "./cellText";
import { lookStyle } from "./CellLegend";
import { COLUMN_GAP } from "./pure";

import { textScale, Txt } from "../primitives/Text";
import { LINE_GAP, RADIUS, SPACE } from "../tokens/theme";
import { useTheme } from "../tokens/useTheme";

import type { ColumnCell, ColumnMarker, MarkerState } from "./SemesterColumns";

const GAP = COLUMN_GAP;
const NOW_BORDER = 2;
const TIGHT = 2;
export function Diamond({ state }: { state: MarkerState }) {
  const { colors } = useTheme();
  const colour = { done: colors.good, open: colors.accentText, missed: colors.bad, unentered: colors.borderStrong }[
    state
  ];
  return (
    <View style={[styles.diamond, { borderColor: colour, backgroundColor: state === "open" ? colors.card : colour }]} />
  );
}

export function Marker({ marker }: { marker: ColumnMarker }) {
  return (
    <View style={styles.marker}>
      <Diamond state={marker.state} />
      <Txt variant="small" tone={marker.state === "missed" ? "bad" : "text"} fit={0.7} style={styles.flex}>
        {marker.label}
      </Txt>
    </View>
  );
}

export function Cell({
  cell,
  unit,
  roomy,
  room,
  compact,
  names,
  corner,
}: {
  cell: ColumnCell;
  unit: number;
  roomy: boolean;
  /** The width of the cell's text. */
  room: number;
  compact: boolean;
  names: boolean;
  corner: number;
}) {
  const theme = useTheme();
  const { fontScale } = useWindowDimensions();
  const set = (text: string) => cellText(text, room / textScale("small", fontScale));
  const tall = cell.ects * unit >= 40;
  const look = lookStyle(theme, cell.look);
  const quiet = cell.look === "open" || cell.look === "suggested" || cell.look === "extra";
  // A wide column names the module once, in full, under its code (not "B110 BWL" over "Einführung in die BWL").
  const full = names && roomy ? (cell.name ?? cell.detail) : undefined;
  // A narrow column has room for the code alone; a gap of the plan says its ECTS.
  const content = compact ? (
    <View
      style={[
        styles.cell,
        styles.compactCell,
        { minHeight: Math.max(20, cell.ects * unit), borderRadius: corner },
        look,
      ]}
    >
      <Txt variant="small" tone={quiet ? "muted" : "text"} tabular fit={0.7}>
        {cell.look === "open" ? String(Math.round(cell.ects * 10) / 10).replace(".", ",") : cell.label}
      </Txt>
    </View>
  ) : (
    // A gap of the plan says its block in its middle, as Obsidian's: at the top of a tall dashed box it read as an empty frame.
    <View
      style={[
        styles.cell,
        { minHeight: Math.max(22, cell.ects * unit), borderRadius: corner },
        look,
        cell.look === "open" ? styles.middle : null,
      ]}
    >
      <View style={styles.cellLine}>
        <Txt variant={cell.look === "open" ? "small" : "label"} tone={quiet ? "muted" : "text"} style={styles.label}>
          {set(cell.label)}
          {roomy && cell.detail && !full ? (
            <Txt variant="small" tone="muted">
              {` ${cell.detail}`}
            </Txt>
          ) : null}
        </Txt>
        {cell.value ? (
          <Txt variant="small" tone={quiet ? "muted" : "text"} tabular>
            {cell.value}
          </Txt>
        ) : null}
      </View>
      {(tall || names) && !roomy && cell.detail ? (
        <Txt variant="small" tone="muted">
          {set(cell.detail)}
        </Txt>
      ) : null}
      {full ? (
        <Txt variant="small" tone="muted">
          {set(full)}
        </Txt>
      ) : null}
    </View>
  );
  if (!cell.onPress)
    return (
      <View accessible accessibilityLabel={cell.accessibilityLabel}>
        {content}
      </View>
    );
  return (
    <Pressable
      onPress={cell.onPress}
      accessibilityRole="button"
      accessibilityLabel={cell.accessibilityLabel}
      style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  stack: { gap: SPACE.s },
  row: { flexDirection: "row", gap: GAP, alignItems: "stretch" },
  named: { flexDirection: "row", flexWrap: "wrap", columnGap: SPACE.m, rowGap: SPACE.xs },
  flex: { flex: 1, minWidth: 0 },
  column: { borderRadius: RADIUS.card, borderWidth: StyleSheet.hairlineWidth, padding: GAP, gap: GAP },
  compactColumn: { padding: TIGHT, gap: TIGHT },
  now: { borderWidth: NOW_BORDER },
  head: { paddingHorizontal: TIGHT, paddingBottom: TIGHT, justifyContent: "center" },
  // A head that selects its semester is a 44 pt target, the compact head's height included (it comes last).
  target: { minHeight: 44 },
  compactHead: { paddingHorizontal: 1, minHeight: 36, alignItems: "center" },
  diamonds: { flexDirection: "row", justifyContent: "center", gap: GAP, paddingVertical: TIGHT },
  compactCell: { paddingHorizontal: TIGHT, paddingVertical: TIGHT, alignItems: "center", justifyContent: "center" },
  marker: { flexDirection: "row", alignItems: "center", gap: GAP, paddingHorizontal: TIGHT },
  diamond: { width: 9, height: 9, borderWidth: 1.5, transform: [{ rotate: "45deg" }], marginHorizontal: 1 },
  cells: { gap: GAP },
  cell: { borderWidth: 1, paddingHorizontal: GAP, paddingVertical: GAP, gap: LINE_GAP },
  middle: { justifyContent: "center" },
  // The value sits at the right end, or under the label when both don't fit on one line.
  cellLine: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "flex-start",
    columnGap: GAP,
  },
  label: { flexShrink: 1 },
});
