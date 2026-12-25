import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { SPACE, TAP, textWidth, Txt, TYPE, useLayout, useTheme } from "../../../../ui";
import type { Day } from "../dayTypes";
import { Press } from "../parts";
import { Serif } from "../Serif";
import { usePoster } from "./usePoster";
import { datesOf, figuresOf, type DateColumn, type Figure } from "./waits";

const longestWord = (text: string) =>
  Math.max(...text.split(/[ -]/).map((word) => textWidth(word, "semibold", TYPE.dense)));

/** "Übungsblatt 4" keeps its number on its line, as `typeset` does where it may hyphenate. */
const LAST_SHORT = / (?=\S{1,2}$)/;
const NO_BREAK = String.fromCharCode(0xa0);
const kept = (title: string) => title.replace(LAST_SHORT, NO_BREAK);

/** A column's own padding and its hairline. */
const PADS = SPACE.m + SPACE.xs + 1;

/** Under the poster only its type goes on: the next dates as large days, then the figures of the day, parted by hairlines. */
export function WhatWaits({ day }: { day: Day }) {
  const { colors } = useTheme();
  const { side, width, large, meta } = usePoster();
  const { margin } = useLayout();
  const dates = datesOf(day);
  const figures = figuresOf(day);
  const column = width / 2 - PADS;
  // A word wider than its column would break: then the dates stand under each other.
  const stacked = large || (dates.length > 1 && dates.some((item) => longestWord(kept(item.title)) * meta > column));
  // Each as wide as its title where both fit on one line so, else halves.
  const needs = dates.map((item) => textWidth(item.title, "semibold", TYPE.dense) * meta * 1.05 + PADS);
  const fit = dates.length < 3 && needs.reduce((sum, need) => sum + need, 0) <= width;
  // Two on a line: a third, the furthest away, has its own under them.
  const rows = stacked ? [dates] : [dates.slice(0, 2), dates.slice(2)].filter((row) => row.length > 0);
  const rule = { borderColor: colors.border };
  return (
    <View style={[styles.all, { paddingHorizontal: side - margin }]}>
      {rows.map((row) => (
        <View key={row[0]?.key} style={stacked ? styles.stack : styles.columns}>
          {row.map((item, i) => (
            <DateLeaf
              key={item.key}
              item={item}
              wide={row.length === 1}
              style={stacked ? null : [{ flex: fit ? needs[i] : 1 }, i ? [styles.next, rule] : null]}
            />
          ))}
        </View>
      ))}
      {figures.length ? (
        <View style={[styles.figures, large ? styles.stack : styles.columns, rule]}>
          {figures.map((item, i) => (
            <FigureCell key={item.key} item={item} row={large} style={!large && i ? [styles.next, rule] : null} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

function DateLeaf({ item, wide, style }: { item: DateColumn; wide: boolean; style: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  const { short, large, width, meta } = usePoster();
  const colour = item.key === "deadline" ? colors.warn : colors.bad;
  return (
    <Press
      onPress={item.open}
      label={item.label}
      style={[styles.date, wide && !large && item.number ? styles.beside : null, style]}
    >
      {item.number ? (
        <View style={styles.baseline}>
          <Serif size={short ? 44 : 52} leading={1} colour={colour}>
            {item.number.day}
          </Serif>
          <Serif size={22} leading={1.2} colour={colour}>
            {item.number.month}
          </Serif>
        </View>
      ) : (
        <Serif size={22} leading={1.3} colour={colors.muted} wraps>
          {item.quiet ?? ""}
        </Serif>
      )}
      <View style={wide && !large ? styles.grow : null}>
        {/* Broken between its words; only one wider than the line may take a hyphen. */}
        <Txt variant="denseTitle" hyphens={longestWord(kept(item.title)) * meta > width - PADS}>
          {kept(item.title)}
        </Txt>
        {item.line ? (
          <Txt variant="meta" tone={item.soon ? "warn" : "muted"} weight={item.soon ? "semibold" : "regular"} tabular>
            {item.line}
          </Txt>
        ) : null}
      </View>
    </Press>
  );
}

function FigureCell({ item, row, style }: { item: Figure; row: boolean; style: StyleProp<ViewStyle> }) {
  return (
    <Press
      onPress={item.open}
      label={item.label}
      style={[row ? styles.figureRow : [styles.figure, styles.grow], style]}
    >
      <Serif size={item.word ? 19 : 32} leading={item.word ? 1.6 : 1.1} wraps>
        {item.value}
      </Serif>
      <View>
        <Txt variant="small">{item.caption}</Txt>
        {item.second ? (
          <Txt variant="small" tone="muted">
            {item.second}
          </Txt>
        ) : null}
      </View>
    </Press>
  );
}

const styles = StyleSheet.create({
  all: { gap: SPACE.m },
  columns: { flexDirection: "row" },
  stack: { gap: SPACE.m },
  grow: { flex: 1, minWidth: 0 },
  next: { borderLeftWidth: 1, paddingLeft: SPACE.m },
  date: { minHeight: TAP, paddingRight: SPACE.xs, minWidth: 0 },
  beside: { flexDirection: "row", alignItems: "center", gap: SPACE.l },
  baseline: { flexDirection: "row", alignItems: "baseline", gap: 5 },
  figures: { borderTopWidth: 1, paddingTop: SPACE.m },
  figure: { minHeight: TAP, paddingRight: SPACE.xs },
  figureRow: { flexDirection: "row", alignItems: "center", gap: SPACE.m, minHeight: TAP },
});
