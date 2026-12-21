import { Fragment, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View, type LayoutChangeEvent } from "react-native";
import { endNoteForm } from "./fitEndNote";
import { fitRows } from "./rowFit";
import { Icon } from "./Icon";
import { ICON } from "../tokens/iconSize";
import { textScale, Txt } from "./Text";
import { textWidth } from "../text/textWidth";
import { SPACE, TYPE } from "../tokens/theme";
import { useLayout } from "../tokens/useLayout";
import { useTheme } from "../tokens/useTheme";

/** The "more" row's height before it is measured: a dense row's. */
const MORE_GUESS = 48;

export interface FitRowsProps {
  /** `group`: the row begins a group under its own name, with no hairline above it. */
  rows: readonly { key: string; node: ReactNode; group?: boolean }[];
  /** The whole list (the student opened the rest), or as many rows as fit the place this list gets (`flex: 1`). */
  expanded: boolean;
  onExpand: (expanded: boolean) => void;
  /** "4 weitere Fristen". */
  moreLabel: (hidden: number) => string;
  /**
   * In the page's flow instead of a place of its own (Heute's lists under the week): at most this many rows until opened, nothing
   * measured. Unset, the rows that fit the place.
   */
  limit?: number;
  /**
   * The place's height where it isn't a flex box of its own (Heute's card in the exam season: what its column leaves under the
   * exams; the lists' card beside the week): the list is as tall as its rows, and one none of whose rows fit shows nothing rather
   * than a "more" row alone. Unset, the list takes `flex: 1` and measures its place.
   */
  height?: number;
  /**
   * In a place taller than the whole list, the line in the "more" row's place that says nothing follows, its longest form that fits
   * one line ("Keine weiteren Termine in den nächsten vier Wochen", "Keine weiteren Termine"): the place's spare height under the
   * last row read as rows still to come.
   */
  endNote?: readonly string[];
}

/**
 * Rows in a column beside another (Heute's lists beside the week on an iPad): never a scroll of its own, but the rows that fit
 * whole, then one row naming the rest, which opens the whole list in place (the page then grows and scrolls as one) and closes
 * it again at its end. The rows are measured as they lie: the first pass draws all, clipped, the next only those that fit.
 */
export function FitRows({ rows, expanded, onExpand, moreLabel, limit, height, endNote }: FitRowsProps) {
  const { colors } = useTheme();
  const { pad } = useLayout();
  const [measuredRoom, setRoom] = useState<{ width: number; height: number } | null>(null);
  const room = measuredRoom && height !== undefined ? { width: measuredRoom.width, height } : measuredRoom;
  // Each row's lower edge and the width it was measured at: another width (or a new row) measures again.
  const [edges, setEdges] = useState<ReadonlyMap<string, { bottom: number; width: number }>>(new Map());
  const [moreHeight, setMoreHeight] = useState(MORE_GUESS);
  const [noteHeight, setNoteHeight] = useState<number | null>(null);
  const noteSize = TYPE.meta * textScale("meta", useWindowDimensions().fontScale);
  const known = rows.map((row) => {
    const edge = edges.get(row.key);
    return edge && room && edge.width === room.width ? edge.bottom : undefined;
  });
  const measured = room !== null && known.every((b) => b !== undefined);
  const count = expanded
    ? rows.length
    : limit !== undefined
      ? Math.min(limit, rows.length)
      : !measured
        ? rows.length
        : fitRows(known as number[], room.height, moreHeight);
  const hidden = rows.length - count;
  // The end's line where every row shows and it fits under the last one at its own height, in a form that fits at its size.
  const last = known[known.length - 1];
  const note =
    endNote?.length && !expanded && limit === undefined && measured && hidden === 0 && last !== undefined
      ? endNoteForm({
          forms: endNote,
          last,
          room: room.height,
          rowHeight: moreHeight,
          noteHeight,
          widthOf: (form) => textWidth(form, "regular", noteSize),
          available: room.width - 2 * pad,
        })
      : null;

  const onRoom = (e: LayoutChangeEvent) => {
    if (expanded || limit !== undefined) return;
    const { width: w, height: h } = e.nativeEvent.layout;
    setRoom((old) => (old && old.width === w && old.height === h ? old : { width: w, height: h }));
  };
  const onRow = (key: string) => (e: LayoutChangeEvent) => {
    if (limit !== undefined) return;
    const { y, height, width } = e.nativeEvent.layout;
    const bottom = y + height;
    setEdges((old) => {
      const edge = old.get(key);
      return edge && edge.bottom === bottom && edge.width === width ? old : new Map(old).set(key, { bottom, width });
    });
  };
  const toggle = (label: string, open: boolean) => (
    <Pressable
      key="more"
      onPress={() => onExpand(open)}
      onLayout={open ? (e) => setMoreHeight(e.nativeEvent.layout.height) : undefined}
      accessibilityRole="button"
      accessibilityState={{ expanded: !open }}
      style={({ pressed }) => [
        styles.more,
        { paddingHorizontal: pad, borderTopColor: colors.border },
        pressed ? { backgroundColor: colors.surface2 } : null,
      ]}
    >
      <Txt variant="meta" tone="accentText" style={styles.moreText}>
        {label}
      </Txt>
      <Icon
        name={open ? "chevron.down" : "chevron.up"}
        size={ICON.chevron}
        color={colors.accentText}
        weight="semibold"
      />
    </Pressable>
  );

  if (height !== undefined && measured && !expanded && count === 0) return <View onLayout={onRoom} />;
  return (
    <View
      style={
        expanded || limit !== undefined
          ? null
          : height !== undefined
            ? [styles.clip, { maxHeight: height }]
            : styles.room
      }
      onLayout={onRoom}
    >
      {rows.slice(0, count).map((row, index) => (
        <Fragment key={row.key}>
          {index > 0 && !row.group ? (
            <View style={[styles.hairline, { backgroundColor: colors.border, marginLeft: pad }]} />
          ) : null}
          <View onLayout={onRow(row.key)}>{row.node}</View>
        </Fragment>
      ))}
      {hidden > 0 ? toggle(moreLabel(hidden), true) : null}
      {note ? (
        <View
          style={[styles.more, { paddingHorizontal: pad, borderTopColor: colors.border }]}
          onLayout={(e) => setNoteHeight(e.nativeEvent.layout.height)}
        >
          <Txt variant="meta" tone="muted" fit={0.9}>
            {note}
          </Txt>
        </View>
      ) : null}
      {expanded ? toggle("Weniger anzeigen", false) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // Clipped while the first pass draws every row to measure it.
  room: { flex: 1, overflow: "hidden" },
  clip: { overflow: "hidden" },
  hairline: { height: StyleSheet.hairlineWidth },
  more: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACE.xs,
    minHeight: 44,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  moreText: { fontWeight: "600" },
});
