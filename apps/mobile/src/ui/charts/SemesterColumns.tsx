import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { lookStyle, type CellLook } from "./CellLegend";
import { COLUMN_GAP } from "./pure";
import { concentric } from "../tokens/radius";
import { keepParts, partRuns } from "../text/format";
import { Txt } from "../primitives/Text";
import { LINE_GAP, RADIUS, SPACE } from "../tokens/theme";
import { typeset } from "../text/typeset";
import { useTheme } from "../tokens/useTheme";

export { CellLegend, type CellLook } from "./CellLegend";

export interface ColumnCell {
  key: string;
  /** Code or block name. */
  label: string;
  /** Short name, shown where the column has room. */
  detail?: string;
  /** Full name, under the code in a wide column with `names` instead of the short name. */
  name?: string;
  /** Right end: a grade, or the ECTS of a share or a gap. */
  value?: string;
  /** Height: one ECTS is `unit` points. */
  ects: number;
  look: CellLook;
  accessibilityLabel: string;
  onPress?: () => void;
}

export type MarkerState = "done" | "open" | "missed";

export interface ColumnMarker {
  key: string;
  label: string;
  state: MarkerState;
}

export interface SemesterColumn {
  key: string;
  /** "3. FS", or the semester where it has no number. */
  title: string;
  sub: string;
  /** ECTS line under the title ("18 / 30 ECTS"). */
  meta: string;
  /** The same for a narrow column ("18/30"). */
  metaShort: string;
  /** The semester of today: the "jetzt" ring. */
  now: boolean;
  markers: readonly ColumnMarker[];
  cells: readonly ColumnCell[];
  accessibilityLabel: string;
}

const MIN_WIDTH = 86;
/** From this width a column's head runs as one line ("1. FS · WS 2025/26 · 30 ECTS"), breaking only between its parts. */
const ONE_LINE_HEAD = 140;
/** A phone fits six semesters at this width: code only, the milestones named under the grid. */
const COMPACT_WIDTH = 46;
const SCROLL_WIDTH = 116;
/** Every space inside the grid (between columns, cells, a cell's parts); a page that sets columns side by side in parts keeps them equally wide with it. */
const GAP = COLUMN_GAP;
export { COLUMN_GAP };
/** The phone's compact columns and the few nudges (a head's inset, a diamond row) that need less than `GAP`. */
const TIGHT = 2;
/** The current semester's column border. */
const NOW_BORDER = 2;

type Mode = "full" | "compact" | "scroll";

/**
 * Semesters side by side, each a column of cells as tall as their ECTS: a full semester is a full column, a light one shows its
 * gap. Cells take the colour of their state (done, running, failed), planned ones are framed, gaps of the plan dashed; diamonds
 * mark milestones. Columns share the width while each keeps ~86 pt; narrower (a phone) they go compact, codes only and the
 * milestones named under the grid, so the whole study fits one screen; only beyond that they scroll sideways, starting at
 * the selected one. Tapping a column's head selects it.
 */
export function SemesterColumns({ columns, selected, onSelect, unit = 4, names = false, onPage = false }: {
  columns: readonly SemesterColumn[];
  selected?: string | null;
  onSelect?: (key: string) => void;
  unit?: number;
  /**
   * Every cell names its module under its code, in as many lines as it takes (the Musterstudienplan), not only a tall one; a
   * wide column (an iPad's) by its full name.
   */
  names?: boolean;
  /** The columns lie on the page, not in a card (the Musterstudienplan): each is a surface of its own, its line in `frame`. */
  onPage?: boolean;
}) {
  const [width, setWidth] = useState(0);
  // Larger text needs wider columns: a code and a grade still share a line at one size up.
  const { fontScale } = useWindowDimensions();
  const grow = Math.max(1, Math.min(fontScale, 1.6));
  const scrollWidth = Math.round(SCROLL_WIDTH * grow);
  const n = columns.length;
  const mode: Mode =
    n * MIN_WIDTH * grow + (n - 1) * GAP <= width ? "full" : n * COMPACT_WIDTH * grow + (n - 1) * GAP <= width ? "compact" : "scroll";
  const body = (columnWidth: number) =>
    columns.map((column) => (
      <Column key={column.key} names={names} onPage={onPage} column={column} width={columnWidth} compact={mode === "compact"} selected={selected === column.key} onSelect={onSelect} unit={unit} />
    ));
  const start = Math.max(0, columns.findIndex((c) => c.key === selected) - 1) * (scrollWidth + GAP);
  const named = columns.flatMap((column) => column.markers.map((marker) => ({ ...marker, key: `${column.key}-${marker.key}`, label: `${column.title} ${marker.label}` })));
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={styles.stack}>
      {width === 0 ? null : mode === "scroll" ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentOffset={{ x: start, y: 0 }} contentContainerStyle={styles.row}>
          {body(scrollWidth)}
        </ScrollView>
      ) : (
        <View style={styles.row}>
          {body((width - (n - 1) * GAP) / n)}
        </View>
      )}
      {mode === "compact" && named.length ? (
        <View style={styles.named}>
          {named.map((marker) => (
            <Marker key={marker.key} marker={marker} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

function Column({ column, width, compact, selected, onSelect, unit, names, onPage }: {
  column: SemesterColumn;
  width: number;
  compact: boolean;
  selected: boolean;
  onSelect?: (key: string) => void;
  unit: number;
  names: boolean;
  onPage: boolean;
}) {
  const { colors } = useTheme();
  // A cell follows the column's curve: inset by the column's padding and border (convention 13).
  const corner = concentric(RADIUS.card, (compact ? TIGHT : GAP) + (column.now ? NOW_BORDER : StyleSheet.hairlineWidth));
  return (
    <View
      style={[
        styles.column,
        compact ? styles.compactColumn : null,
        { width },
        { backgroundColor: selected ? colors.accentSoft : colors.card, borderColor: column.now ? colors.accentText : onPage ? colors.frame : colors.border },
        column.now ? styles.now : null,
      ]}
    >
      <Pressable
        onPress={onSelect ? () => onSelect(column.key) : undefined}
        accessibilityRole={onSelect ? "button" : undefined}
        accessibilityState={onSelect ? { selected } : undefined}
        accessibilityLabel={column.accessibilityLabel}
        style={[styles.head, compact ? styles.compactHead : null, onSelect ? styles.target : null]}
      >
        {!compact && width >= ONE_LINE_HEAD ? (
          // Breaks only between the parts (`keepParts`).
          <Txt variant="label" tone={selected ? "accentText" : "text"}>
            {keepParts(column.title)}
            <Txt variant="small" tone="muted" tabular>
              {keepParts(partRuns([column.title, column.sub, column.meta]).slice(1).join(""))}
            </Txt>
          </Txt>
        ) : (
          <>
            <Txt variant="label" tone={selected ? "accentText" : "text"} fit={0.75}>
              {column.title}
            </Txt>
            {compact ? null : (
              <Txt variant="small" tone="muted" fit={0.8}>
                {column.sub}
              </Txt>
            )}
            <Txt variant="small" tone="muted" tabular fit={0.75}>
              {compact ? column.metaShort : column.meta}
            </Txt>
          </>
        )}
      </Pressable>
      {column.markers.length ? (
        compact ? (
          <View style={styles.diamonds}>
            {column.markers.map((marker) => (
              <Diamond key={marker.key} state={marker.state} />
            ))}
          </View>
        ) : (
          column.markers.map((marker) => <Marker key={marker.key} marker={marker} />)
        )
      ) : null}
      <View style={styles.cells}>
        {column.cells.map((cell) => (
          <Cell key={cell.key} cell={cell} unit={unit} roomy={width >= 140} compact={compact} names={names} corner={corner} />
        ))}
      </View>
    </View>
  );
}

function Diamond({ state }: { state: MarkerState }) {
  const { colors } = useTheme();
  const colour = state === "done" ? colors.good : state === "missed" ? colors.bad : colors.accentText;
  return <View style={[styles.diamond, { borderColor: colour, backgroundColor: state === "open" ? colors.card : colour }]} />;
}

function Marker({ marker }: { marker: ColumnMarker }) {
  return (
    <View style={styles.marker}>
      <Diamond state={marker.state} />
      <Txt variant="small" tone={marker.state === "missed" ? "bad" : "text"} fit={0.7} style={styles.flex}>
        {marker.label}
      </Txt>
    </View>
  );
}

function Cell({ cell, unit, roomy, compact, names, corner }: { cell: ColumnCell; unit: number; roomy: boolean; compact: boolean; names: boolean; corner: number }) {
  const theme = useTheme();
  const tall = cell.ects * unit >= 40;
  const look = lookStyle(theme, cell.look);
  const quiet = cell.look === "open" || cell.look === "suggested" || cell.look === "extra";
  // A wide column names the module once, in full, under its code (not "B110 BWL" over "Einführung in die BWL").
  const full = names && roomy ? (cell.name ?? cell.detail) : undefined;
  // A narrow column has room for the code alone; a gap of the plan says its ECTS.
  const content = compact ? (
    <View style={[styles.cell, styles.compactCell, { minHeight: Math.max(20, cell.ects * unit), borderRadius: corner }, look]}>
      <Txt variant="small" tone={quiet ? "muted" : "text"} tabular fit={0.7}>
        {cell.look === "open" ? String(Math.round(cell.ects * 10) / 10).replace(".", ",") : cell.label}
      </Txt>
    </View>
  ) : (
    // A gap of the plan says its block in its middle, as Obsidian's: at the top of a tall dashed box it read as an empty frame.
    <View style={[styles.cell, { minHeight: Math.max(22, cell.ects * unit), borderRadius: corner }, look, cell.look === "open" ? styles.middle : null]}>
      <View style={styles.cellLine}>
        <Txt variant={cell.look === "open" ? "small" : "label"} tone={quiet ? "muted" : "text"} style={styles.label}>
          {/* Set by hand: with the detail nested, Txt gets no plain string to hyphenate ("Schwerpun|ktbereiche" in a phone's cell). */}
          {typeset(cell.label)}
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
          {cell.detail}
        </Txt>
      ) : null}
      {full ? (
        <Txt variant="small" tone="muted">
          {full}
        </Txt>
      ) : null}
    </View>
  );
  if (!cell.onPress) return <View accessible accessibilityLabel={cell.accessibilityLabel}>{content}</View>;
  return (
    <Pressable onPress={cell.onPress} accessibilityRole="button" accessibilityLabel={cell.accessibilityLabel} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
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
  cellLine: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "flex-start", columnGap: GAP },
  label: { flexShrink: 1 },
});
