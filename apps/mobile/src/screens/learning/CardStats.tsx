import { addDays, fromDayNumber, learningDay, weekday, type DeckId } from "@studium-autopilot/core";
import { useMemo } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { useSnapshot } from "../../state/store";
import { count } from "../../ui/format";
import { Card } from "../../ui/Card";
import { DayBars } from "../../ui/DayBars";
import { DayHeatmap } from "../../ui/DayHeatmap";
import { SegmentBar } from "../../ui/SegmentBar";
import { Txt } from "../../ui/Text";
import { RADIUS, SPACE } from "../../ui/theme";
import { useLayout } from "../../ui/useLayout";
import { useTheme } from "../../ui/useTheme";
import { useNow } from "../model/useNow";
import {
  asideText,
  forecastAxis,
  forecastDayText,
  forecastWindow,
  heatLevel,
  heatmapDay,
  historyDayText,
  historySummary,
  maturity,
  statFigures,
  type MaturityKind,
  type StatFigure,
} from "./cardStatsModel";

/**
 * Cards by maturity, told apart by brightness and edge, not by shade alone (21's check, 12.11.: neu, lernen and jung stood
 * 1.4–1.7:1 apart): new an outline, learning the middle mark inside a strong edge, young the middle mark, mature the strong one.
 * Marks stand 3:1 from the card and from each other (`theme.marks`).
 */
export function useMaturityMarks(colour: string): Readonly<Record<MaturityKind, { fill: string; edge?: string }>> {
  const theme = useTheme();
  const middle = theme.mark(colour, "middle");
  const strong = theme.mark(colour, "strong");
  return { new: { fill: theme.colors.card, edge: middle }, learning: { fill: middle, edge: strong }, young: { fill: middle }, mature: { fill: strong } };
}

/**
 * Statistics of one deck or all of them (`deckId` null), in the learning category's colour on every Karteikarten page (the deck's
 * block was its module's green, the overview's purple: one block, two looks, review 11.11.): today, recall against
 * the target, tomorrow, the days in a row; the cards by maturity as one bar; the cards due as bars per day, up to the last day
 * with cards (of 31); the weeks of ratings that fit as a heatmap, its line naming those weeks. On a wide iPad the figures stand
 * in one row across the card, two over each chart, with the maturity bar right under them, then Fällig over two weeks or more
 * beside the heatmap, its bars as tall as the heatmap's grid (review o4: beside the heatmap the figures floated over a void,
 * and Fällig ran low and flat across the card). Its bars are the colour's middle mark, the maturity bar's "jung": at that size
 * the colour itself was the heaviest thing on the page in light and the brightest in dark. A tap on a chart says the picked
 * day. Figures and charts with nothing in them stay away (a new deck shows its maturity bar only).
 */
export function CardStats({ deckId, label, color }: { deckId: DeckId | null; label: string; color: string }) {
  const { learning } = useSnapshot();
  const theme = useTheme();
  const marks = useMaturityMarks(color);
  const { ms } = useNow();
  const { fontScale } = useWindowDimensions();
  const { wide, largeText } = useLayout();
  const stats = useMemo(() => learning.stats(deckId), [learning, deckId]);
  // Learning days begin at the options' hour (4:00), so after midnight "heute" is still the day before.
  const day = fromDayNumber(learningDay(ms, learning.options.dayStartHour));
  const figures = statFigures(stats, learning.options.desiredRetention);
  const parts = maturity(stats);
  const aside = asideText(stats);
  const history = stats.history;
  const due = stats.forecast.reduce((n, x) => n + x, 0);
  const learned = history.some((d) => d.reviews > 0);
  const figure = (f: StatFigure) => (
    <View key={f.label} style={[styles.figure, { minWidth: 120 * Math.min(2.4, Math.max(1, fontScale)) }]}>
      <Txt variant="label" tone="muted">
        {f.label}
      </Txt>
      <Txt variant="metric" tabular>
        {f.value}
      </Txt>
      {f.sub ? (
        <Txt variant="small" tone="muted">
          {f.sub}
        </Txt>
      ) : null}
    </View>
  );
  // Four in a row where they fit (iPad), else two by two; one per row at accessibility sizes.
  const figureRow = figures.length ? <View style={styles.figures}>{figures.map(figure)}</View> : null;
  const bar = (
    <View style={styles.block}>
      <SegmentBar segments={parts.map((p) => ({ value: p.value, color: marks[p.kind].fill, edge: marks[p.kind].edge }))} />
      <View style={styles.legend}>
        {/* Only the kinds the bar shows: "jung 0" said nothing. */}
        {parts.filter((p) => p.value > 0).map((p) => (
          <View key={p.kind} style={styles.entry}>
            <View style={[styles.swatch, { backgroundColor: marks[p.kind].fill, borderColor: marks[p.kind].edge ?? marks[p.kind].fill }]} />
            <Txt variant="small" tone="muted" tabular>
              {`${p.label} ${p.value}`}
            </Txt>
          </View>
        ))}
        {aside ? (
          <Txt variant="small" tone="muted">
            {aside}
          </Txt>
        ) : null}
      </View>
    </View>
  );
  const dueChart = (least: number, grow = false) => {
    const forecast = stats.forecast.slice(0, forecastWindow(stats.forecast, least));
    return due ? (
      <DayBars
        title="Fällig"
        values={forecast}
        color={theme.mark(color, "middle")}
        describe={(i) => forecastDayText(forecast, i, day)}
        summary={`${count(forecast.length, "Tag", "Tage")}: ${count(due, "Karte", "Karten")}`}
        axis={forecastAxis(forecast.length, day)}
        grow={grow}
      />
    ) : null;
  };
  const heatmap = learned ? (
    <DayHeatmap
      title="Gelernt"
      values={history.map((d) => d.reviews)}
      weekday={weekday(day)}
      color={color}
      level={heatLevel}
      dayOf={(weeks, column, row) => heatmapDay(weeks, weekday(day), history.length, column, row)}
      describe={(i) => historyDayText(history[i]!, addDays(day, i - (history.length - 1)), day)}
      summary={(weeks) => historySummary(history, (weeks - 1) * 7 + weekday(day), count(weeks, "Woche", "Wochen"))}
    />
  ) : null;
  if (wide && heatmap) {
    const dueBars = dueChart(14, true);
    if (!dueBars) {
      // Nothing due: the heatmap beside the figures and the bar.
      return (
        <Card label={label}>
          <View style={styles.halves}>
            <View style={styles.half}>
              {figureRow}
              {bar}
            </View>
            <View style={styles.half}>{heatmap}</View>
          </View>
        </Card>
      );
    }
    // Two figures over each chart, so the row reads on the charts' grid; a slot without one stays empty. At accessibility sizes
    // two didn't fit a half: there they wrap as elsewhere.
    const slots = [0, 1, 2, 3].map((i) => (figures[i] ? figure(figures[i]) : <View key={i} style={styles.figure} />));
    return (
      <Card label={label}>
        {figures.length && !largeText ? (
          <View style={styles.halves}>
            <View style={[styles.half, styles.pair]}>{slots.slice(0, 2)}</View>
            <View style={[styles.half, styles.pair]}>{slots.slice(2)}</View>
          </View>
        ) : (
          figureRow
        )}
        {bar}
        {/* Each chart in its half at one height: the bars grow to the heatmap's grid. */}
        <View style={[styles.halves, styles.charts]}>
          <View style={styles.half}>{dueBars}</View>
          <View style={styles.half}>{heatmap}</View>
        </View>
      </Card>
    );
  }
  const dueBars = dueChart(7);
  return (
    <Card label={label}>
      {figureRow}
      {bar}
      {dueBars || heatmap ? (
        <View style={styles.column}>
          {dueBars}
          {heatmap}
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  figures: { flexDirection: "row", flexWrap: "wrap", rowGap: SPACE.m, columnGap: SPACE.l },
  figure: { flexGrow: 1, flexBasis: 0 },
  block: { gap: SPACE.s, marginVertical: SPACE.s },
  legend: { flexDirection: "row", flexWrap: "wrap", columnGap: SPACE.m, rowGap: SPACE.xs, alignItems: "center" },
  entry: { flexDirection: "row", alignItems: "center", gap: 5 },
  swatch: { width: 10, height: 10, borderRadius: RADIUS.cell, borderWidth: 1 },
  column: { gap: SPACE.s },
  half: { flex: 1, minWidth: 0 },
  halves: { flexDirection: "row", gap: SPACE.xl },
  pair: { flexDirection: "row", gap: SPACE.l },
  charts: { marginTop: SPACE.s },
});
