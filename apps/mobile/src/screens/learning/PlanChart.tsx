import { Fragment, useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";

import {
  Hatch,
  keepParts,
  monthShort,
  partRuns,
  SPACE,
  textScale,
  Txt,
  TYPE,
  useLayout,
  useLineRoom,
  useScrub,
  useTheme,
} from "../../ui";
import { useNow } from "../model/useNow";
import { overdueModules, weekReadout } from "./planChartModel";
import { planColours } from "./planColours";
import { namedMarks, PlanLegend, PlanMarks } from "./PlanMarks";
import { axisNow, freeStretch, hourTicks, planWeeks } from "./planWeeksModel";

import { pct, planChartStyles as styles, type PlanChartProps } from "./PlanChartParts";
export type { PlanChartProps } from "./PlanChartParts";

export function PlanChart({ chart, modules, renderWeek, tall = false, weekAction }: PlanChartProps) {
  const theme = useTheme();
  const { colors } = theme;
  const { regular, wide } = useLayout();
  const { fontScale, height: screen } = useWindowDimensions();
  const { today } = useNow();
  const [plot, setPlot] = useState(0);
  const weeks = planWeeks(chart, overdueModules(modules), today);
  const scrub = useScrub(weeks?.weeks.length ?? 0, 0);
  const picked = scrub.index ?? 0;
  const readout = weeks ? weekReadout(weeks, picked, modules, today) : null;
  // On a phone the hours stand under the dates across the week's line, and keep no part whole that is wider (`keepParts`' room).
  const hoursRoom = useLineRoom(
    readout && !regular
      ? [readout.value, readout.understood, readout.catchUp, readout.chapters].flatMap((text) =>
          text ? [{ text }] : [],
        )
      : [],
    TYPE.meta * textScale("meta", fontScale),
  );
  if (!weeks || !readout) return null;
  // Labels grow with the text size (up to the 1.6 the small sizes allow), so the gutter, axis and chips grow with them.
  const grow = Math.min(1.6, Math.max(1, fontScale));
  const gutter = Math.round(42 * grow);
  const axis = Math.round(18 * grow);
  const base = wide ? 160 : regular ? 150 : 112;
  // Review o4 #8: 160 pt on a 1,032 pt iPad left the page that is the chart ending at 57 %.
  const height = tall ? Math.round(Math.min(480, Math.max(base, screen * (regular ? 0.4 : 0.3)))) : base;
  const n = weeks.weeks.length;
  const unit = plot / n;
  // Until the plot has its width, nothing that depends on it is placed (the chips, months and labels would jump).
  const laidOut = plot > 0;
  const { hours, ticks } = hourTicks(weeks.maxMinutes);
  const scale = height / (hours * 60);
  const marks = planColours(theme.look);
  const now = weeks.current >= 0 ? axisNow(weeks.months[0] ? weeks.months[0].at * unit : null, grow) : null;
  const fits = (from: number, to: number, text: number) => (to - from) * unit >= text * grow;
  const pauseInLegend = weeks.breaks.some((b) => !fits(b.from, Math.min(n, b.to), 40));
  // Over the longest stretch of it a break doesn't cross; on a bracket where it has room, else the word alone (a phone's weeks),
  // else only in the week's line.
  const free = weeks.preparation ? freeStretch(weeks.preparation, weeks.breaks) : null;
  const preparation = free && fits(free.from, free.to, 126) ? free : null;
  const bracket = Boolean(preparation && fits(preparation.from, preparation.to, 156));
  const action = weekAction?.(weeks.weeks[picked]!.monday);
  const [value, understood, catchUp, chapters] = partRuns([
    keepParts(readout.value, undefined, hoursRoom.room()),
    readout.understood && keepParts(readout.understood, undefined, hoursRoom.room()),
    readout.catchUp && keepParts(readout.catchUp, undefined, hoursRoom.room()),
    !renderWeek && readout.chapters && keepParts(readout.chapters, undefined, hoursRoom.room()),
  ]);
  const hoursLine = (
    <Txt variant="meta" tone="muted" tabular style={regular ? styles.hoursWide : null}>
      {value}
      {understood ? (
        <Txt variant="meta" tone="good" tabular>
          {understood}
        </Txt>
      ) : null}
      {catchUp ? (
        <Txt variant="meta" tone="warn" tabular>
          {catchUp}
        </Txt>
      ) : null}
      {chapters}
    </Txt>
  );

  return (
    <View style={styles.stack}>
      <View style={styles.chart}>
        <View style={{ width: gutter, height }}>
          {ticks.map((t) => (
            <Txt
              key={t.hours}
              variant="small"
              tone="muted"
              tabular
              fit
              style={[styles.tick, { bottom: Math.min(height - 16, t.hours * 60 * scale - 8) }]}
            >
              {t.label}
            </Txt>
          ))}
        </View>
        <View style={styles.plot} onLayout={(e) => setPlot(e.nativeEvent.layout.width)}>
          <View style={StyleSheet.absoluteFill} pointerEvents="none">
            {weeks.breaks.map((b, i) => (
              // Hatched between two edges: a fill a step off the card all but vanished (review o2 #1: 1.09:1).
              <View
                key={i}
                style={[
                  styles.band,
                  {
                    left: pct(b.from / n),
                    width: pct(Math.min(n, b.to) / n - b.from / n),
                    height,
                    borderColor: colors.borderStrong,
                  },
                ]}
              >
                <Hatch colour={colors.borderStrong} />
                {laidOut && fits(b.from, Math.min(n, b.to), 40) ? (
                  <Txt variant="small" tone="muted" style={[styles.bandLabel, { backgroundColor: colors.card }]}>
                    Pause
                  </Txt>
                ) : null}
              </View>
            ))}
            <View
              style={[
                styles.pick,
                { left: pct(picked / n), width: pct(1 / n), height, backgroundColor: colors.accentSoft },
              ]}
            />
            {[0, ...ticks.map((t) => t.hours)].map((h) => (
              <View key={h} style={[styles.grid, { top: height - h * 60 * scale, backgroundColor: colors.border }]} />
            ))}
            {laidOut && preparation ? (
              // A bracket over the weeks after the last chapter, at "Pause"'s height and 4 pt clear of a band beside it (review o4
              // #8: the word floated over an empty January and touched the hatch on a phone).
              <View
                style={[
                  styles.bracket,
                  {
                    left: preparation.from * unit + SPACE.xs,
                    width: (preparation.to - preparation.from) * unit - 2 * SPACE.xs,
                  },
                ]}
              >
                {bracket ? <View style={[styles.bracketEnd, { backgroundColor: colors.borderStrong }]} /> : null}
                {bracket ? <View style={[styles.bracketLine, { backgroundColor: colors.borderStrong }]} /> : null}
                <Txt variant="small" tone="muted" fit center style={bracket ? null : styles.grow}>
                  Prüfungsvorbereitung
                </Txt>
                {bracket ? <View style={[styles.bracketLine, { backgroundColor: colors.borderStrong }]} /> : null}
                {bracket ? <View style={[styles.bracketEnd, { backgroundColor: colors.borderStrong }]} /> : null}
              </View>
            ) : null}
          </View>
          <View
            {...scrub.handlers}
            style={{ height }}
            accessible
            accessibilityRole="adjustable"
            accessibilityLabel={`Stunden je Woche: ${readout.title}, ${[readout.value, readout.understood, readout.catchUp].filter(Boolean).join(", ")}`}
            accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
            onAccessibilityAction={(e) =>
              scrub.pick(Math.max(0, Math.min(n - 1, picked + (e.nativeEvent.actionName === "increment" ? 1 : -1))))
            }
          >
            <View style={styles.columns} pointerEvents="none">
              {weeks.weeks.map((week) => {
                const parts = [
                  { key: "catchUp", height: week.catchUp * scale },
                  { key: "open", height: week.open * scale },
                  { key: "understood", height: week.understood * scale },
                ].filter((p) => p.height >= 0.5);
                return (
                  <View key={week.monday} style={[styles.column, { paddingHorizontal: unit >= 28 ? 3 : 1 }]}>
                    {parts.map((part, i) => {
                      const last = i === parts.length - 1;
                      const clear = last ? 0 : 2;
                      return (
                        <View
                          key={part.key}
                          style={[
                            { height: part.height },
                            i === 0 ? styles.top : null,
                            part.key === "catchUp"
                              ? marks.overdueOutlined
                                ? [
                                    styles.outlined,
                                    {
                                      borderColor: marks.overdue,
                                      height: Math.max(0, part.height - clear),
                                      marginBottom: clear,
                                    },
                                  ]
                                : { backgroundColor: marks.overdue, borderBottomWidth: clear, borderColor: colors.card }
                              : part.key === "understood"
                                ? { backgroundColor: marks.understood }
                                : [styles.open, { borderColor: marks.open, borderBottomWidth: last ? 1.5 : 0 }],
                          ]}
                        />
                      );
                    })}
                  </View>
                );
              })}
            </View>
            {/* The picked week framed in the accent, over its column (under it the bars hid half the frame on a phone): the
                columns are a picker, and its week heads the list under the legend. */}
            <View
              pointerEvents="none"
              style={[
                styles.pick,
                styles.frame,
                { left: pct(picked / n), width: pct(1 / n), height, borderColor: colors.accentText },
              ]}
            />
          </View>
        </View>
      </View>
      <View style={{ marginLeft: gutter, height: axis }}>
        {now ? (
          <Txt variant="small" tone="accentText" style={[styles.axisLabel, { left: 0 }]}>
            {now}
          </Txt>
        ) : null}
        {laidOut
          ? weeks.months.map((m) => (
              <Fragment key={`${m.month}-${m.at}`}>
                <View style={[styles.monthTick, { left: m.at * unit, backgroundColor: colors.borderStrong }]} />
                <Txt
                  variant="small"
                  tone="muted"
                  style={[styles.axisLabel, m.at / n > 0.94 ? { right: 0 } : { left: m.at * unit + 3 }]}
                >
                  {monthShort(m.month)}
                </Txt>
              </Fragment>
            ))
          : null}
      </View>
      {laidOut ? (
        <View style={{ marginLeft: gutter }}>
          <PlanMarks weeks={weeks.weeks} unit={unit} width={plot} grow={grow} />
        </View>
      ) : null}
      <PlanLegend
        done={weeks.weeks.some((w) => w.understood >= 1)}
        late={weeks.weeks.some((w) => w.catchUp >= 1)}
        exams={weeks.weeks.some((w) => w.exams.length > 0)}
        tests={weeks.weeks.some((w) => w.tests.length > 0)}
        named={namedMarks(unit, grow)}
        pause={laidOut && pauseInLegend}
      />
      {/* The picked week's line right over its chapters (review o2 #10: over the chart it stood far from the list it heads). Its
          dates on a line of their own on a phone, the hours under them (review o4 #2: beside the hours the label broke into five
          lines); the week's time menu at the line's end. */}
      <View accessibilityLiveRegion="polite" style={styles.week} onLayout={hoursRoom.onLayout}>
        <View style={styles.weekLine}>
          <Txt variant="label" style={regular ? styles.titleWide : styles.title}>
            {keepParts(readout.title)}
          </Txt>
          {regular ? hoursLine : null}
          {action}
        </View>
        {regular ? null : hoursLine}
      </View>
      {renderWeek ? renderWeek(weeks.from + picked) : null}
    </View>
  );
}
