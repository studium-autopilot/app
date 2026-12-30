import { Children, Fragment, isValidElement, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { keepParts } from "../text/format";
import { Txt } from "../primitives/Text";
import { RADIUS, SPACE } from "../tokens/theme";
import { useLayout } from "../tokens/useLayout";
import { useTheme } from "../tokens/useTheme";

export interface RowGroupProps {
  /** Group label above the rows. */
  label?: string;
  /** In front of the label: a module's square, so a group of a module carries its colour. */
  lead?: ReactNode;
  /** Right end of the label line. */
  accessory?: ReactNode;
  /** Framed (lists you act in) or frameless with hairlines (reading lists). */
  framed?: boolean;
  /** Only the hairlines between rows, for rows inside a card that already frames them. */
  bare?: boolean;
  /** The group of now (Mensa's next meals): the label in `accentText` and a 3 pt edge of it at the frame's left. */
  now?: boolean;
  /**
   * Two cards side by side under the one label, the first half of the rows on the left, down then across (a folder's long list
   * on a wide iPad); each card at its own height.
   */
  columns?: 1 | 2;
  /** With two columns, the row the second begins at (a folder keeps a series of sessions in one card); else the half. */
  split?: number;
  /**
   * The label and each row are blocks of the page itself, so that `Screen` keeps the row being read where it is when a refresh
   * adds rows above it (Postfach); it looks the same. The page has no gap of its own then (`gap={0}`), and nothing may lie
   * between it and the group. Framed groups in one column, and only rows that never change places: the page would scroll after
   * a row that moved.
   */
  held?: boolean;
  children: ReactNode;
}

/** Rows of one kind, separated by hairlines like iOS Settings. */
export function RowGroup({
  label,
  lead,
  accessory,
  framed = true,
  bare = false,
  now = false,
  columns = 1,
  split,
  held = false,
  children,
}: RowGroupProps) {
  const { colors } = useTheme();
  // The hairline starts where the rows' text does.
  const { pad, stack } = useLayout();
  const rows = Children.toArray(children).filter(isValidElement);
  const second = split !== undefined && split > 0 && split < rows.length ? split : Math.ceil(rows.length / 2);
  const frame = (list: typeof rows) => (
    <View
      style={
        bare
          ? null
          : framed
            ? [
                styles.frame,
                { backgroundColor: colors.card, borderColor: colors.frame },
                now ? { borderLeftColor: colors.accentText } : null,
              ]
            : [styles.frameless, { borderColor: colors.border }]
      }
    >
      {list.map((row, index) => (
        <Fragment key={row.key ?? index}>
          {index > 0 ? (
            <View
              style={[styles.hairline, { backgroundColor: colors.border }, framed || bare ? { marginLeft: pad } : null]}
            />
          ) : null}
          {row}
        </Fragment>
      ))}
      {now && framed && !bare ? <View style={[styles.edge, { backgroundColor: colors.accentText }]} /> : null}
    </View>
  );
  const head =
    label !== undefined || accessory ? (
      // The label starts where the rows' text does (the layout's `pad`), one left edge with the cards' own labels.
      <View style={[styles.labelLine, { paddingHorizontal: pad }, held ? styles.heldLabel : null]}>
        {/* Breaks only between its parts ("Diese Woche · KW 46 · 09.–15.11."); a lead stays on its first line. */}
        <View style={styles.label}>
          {lead ? <View style={styles.lead}>{lead}</View> : null}
          <Txt variant="caps" tone={now ? "accentText" : "muted"} style={styles.labelText}>
            {keepParts(label ?? "")}
          </Txt>
        </View>
        {accessory}
      </View>
    ) : null;
  if (held)
    return (
      <>
        {head}
        {rows.map((row, index) => (
          <View
            key={row.key ?? index}
            style={[
              styles.heldRow,
              { backgroundColor: colors.card, borderColor: colors.frame },
              index === 0 ? styles.heldFirst : null,
              index === rows.length - 1 ? styles.heldLast : null,
            ]}
          >
            {index > 0 ? <View style={[styles.hairline, { backgroundColor: colors.border, marginLeft: pad }]} /> : null}
            {row}
          </View>
        ))}
      </>
    );
  return (
    <View style={styles.group}>
      {head}
      {/* A group without rows is its label alone (a week of a Lernplan with nothing due), never an empty frame. */}
      {rows.length && columns === 2 && rows.length > 1 ? (
        <View style={[styles.columns, { gap: stack }]}>
          {[rows.slice(0, second), rows.slice(second)].map((column, side) => (
            <View key={side} style={styles.column}>
              {frame(column)}
            </View>
          ))}
        </View>
      ) : rows.length ? (
        frame(rows)
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: SPACE.xs },
  labelLine: { flexDirection: "row", alignItems: "center", minHeight: 22, gap: SPACE.s },
  label: { flex: 1, flexDirection: "row", alignItems: "flex-start", gap: SPACE.s },
  // One caps line high, so a lead sits on the label's first line however many it takes.
  lead: { height: 14, justifyContent: "center" },
  labelText: { flex: 1 },
  frame: { borderRadius: RADIUS.card, borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  frameless: { borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth },
  heldLabel: { marginBottom: SPACE.xs },
  // Each row draws its part of the frame.
  heldRow: {
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderRightWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
  },
  heldFirst: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopLeftRadius: RADIUS.card,
    borderTopRightRadius: RADIUS.card,
  },
  heldLast: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomLeftRadius: RADIUS.card,
    borderBottomRightRadius: RADIUS.card,
  },
  hairline: { height: StyleSheet.hairlineWidth },
  columns: { flexDirection: "row", alignItems: "flex-start" },
  column: { flex: 1, minWidth: 0 },
  edge: { position: "absolute", left: 0, top: 0, bottom: 0, width: 3 },
});
