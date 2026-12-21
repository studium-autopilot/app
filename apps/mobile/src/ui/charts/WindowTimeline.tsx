import { useState, type ReactNode } from "react";
import { StyleSheet, useWindowDimensions, View, type DimensionValue, type LayoutChangeEvent } from "react-native";
import { monthShort } from "../text/format";
import { Txt } from "../primitives/Text";
import { RADIUS, SPACE } from "../tokens/theme";
import { axisLabels, type AxisBar, type TimeAxis } from "./timeline";
import { useTheme } from "../tokens/useTheme";
import { windowColours } from "../tokens/windowColours";

/** What a window is to the student now: open (the part behind today quieter), one they are in already, coming, or closed. */
export type WindowState = "open" | "registered" | "upcoming" | "closed";

const pct = (share: number): DimensionValue => `${Math.round(share * 10000) / 100}%`;
/** Room a month label and "heute" take at the default text size; they grow with it. */
const MONTH_WIDTH = 26;
const TODAY_WIDTH = 36;

/**
 * The axis over a list of windows: each month's name right of where it begins, the month the axis starts in at its left edge
 * (bars began in October under an axis that named November first: review o2), and "heute" in the accent right of where the
 * line runs: on the months' line where it stands clear of them, else on its own line under them, right over the rows' line
 * (`axisLabels`). A month steps aside only for the next month.
 */
export function TimelineHead({ axis }: { axis: TimeAxis }) {
  const [width, setWidth] = useState(0);
  const scale = Math.min(useWindowDimensions().fontScale, 1.6);
  const line = Math.ceil(16 * scale);
  const { months, todayBelow } = axisLabels(axis, width, {
    month: MONTH_WIDTH * scale,
    today: TODAY_WIDTH * scale,
    gap: SPACE.s,
  });
  return (
    <View
      style={{ height: todayBelow ? 2 * line : line }}
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      accessible={false}
    >
      {width > 0
        ? months.map((m) => (
            <Txt key={m.at} variant="small" tone="muted" style={[styles.headLabel, { left: pct(m.at) }]}>
              {monthShort(m.month)}
            </Txt>
          ))
        : null}
      <Txt
        variant="small"
        tone="accentText"
        style={[styles.headLabel, styles.today, { left: pct(axis.today), top: todayBelow ? line : 0 }]}
        numberOfLines={1}
      >
        heute
      </Txt>
    </View>
  );
}

/**
 * One window as a bar on the shared axis: a faint track for the whole axis, hairlines at the months, the window in the colour
 * of its state, and today's line in the accent through every row, as in the week grid's "jetzt". `swatch`: the bar alone, as
 * the legend draws it (today's line only where the bar has a part behind today).
 */
export function WindowBar({
  axis,
  bar,
  state,
  slim,
  swatch,
}: {
  axis: TimeAxis;
  bar: AxisBar;
  state: WindowState;
  slim?: boolean;
  swatch?: boolean;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const colour = state === "registered" ? colors.good : colors.warn;
  const parts = windowColours(theme.look, state === "registered");
  const corners = [bar.openStart ? styles.openStart : null, bar.openEnd ? styles.openEnd : null];
  // A phone's compact row takes a thinner bar, so the row stays near 60 pt.
  const height = slim ? SLIM : BAR;
  const span = (from: number, to: number) => ({ left: pct(from), width: pct(Math.max(0, to - from)), height });
  let window: ReactNode;
  // Closed windows as the neutral mark, 3:1 from the card: `borderStrong` all but vanished on the dark track (review o1).
  if (state === "closed")
    window = <View style={[styles.bar, span(bar.from, bar.to), { backgroundColor: theme.marks.neutral }, corners]} />;
  else if (state === "upcoming")
    window = (
      <View
        style={[
          styles.bar,
          styles.outlined,
          span(bar.from, bar.to),
          { backgroundColor: theme.tint(colour, "soft", colors.card), borderColor: parts.ahead },
          corners,
        ]}
      />
    );
  else {
    // The part behind today quieter, so what is left of the window reads as its length.
    const cut = Math.min(bar.to, Math.max(bar.from, axis.today));
    window = (
      <View style={[styles.bar, span(bar.from, bar.to), { backgroundColor: parts.ahead }, corners]}>
        {cut > bar.from ? (
          <View
            style={[
              styles.behind,
              { width: pct((cut - bar.from) / (bar.to - bar.from)), backgroundColor: parts.behind },
            ]}
          />
        ) : null}
      </View>
    );
  }
  const now = !swatch || state === "open" || state === "registered";
  return (
    <View style={[styles.track, { height: height + 6 }]} accessible={false}>
      {swatch ? null : <View style={[styles.rail, { height, backgroundColor: colors.surface2 }]} />}
      {axis.months.map((m) => (
        <View key={m.at} style={[styles.tick, { left: pct(m.at), backgroundColor: colors.border }]} />
      ))}
      {window}
      {now ? <View style={[styles.now, { left: pct(axis.today), backgroundColor: colors.accentText }]} /> : null}
    </View>
  );
}

const LEGEND_ORDER: readonly WindowState[] = ["open", "upcoming", "registered", "closed"];
const LEGEND_LABEL: Readonly<Record<WindowState, string>> = {
  open: "offen, vor heute blasser",
  upcoming: "demnächst",
  registered: "angemeldet",
  closed: "vorbei",
};
const SWATCH_AXIS: TimeAxis = { start: "", end: "", months: [], today: 0.45 };
const SWATCH_BAR: AxisBar = { from: 0, to: 1, openStart: false, openEnd: false };

/**
 * The bars' styles named in one line, each with its swatch drawn as the bars are (review o1, 12.11.: five bar styles and no
 * legend); only the states the list shows.
 */
export function WindowLegend({ states }: { states: ReadonlySet<WindowState> }) {
  const shown = LEGEND_ORDER.filter((state) => states.has(state));
  return (
    <View
      style={styles.legend}
      accessible
      accessibilityLabel={`Balken: ${shown.map((state) => LEGEND_LABEL[state]).join(", ")}`}
    >
      {shown.map((state) => (
        <View key={state} style={styles.legendEntry}>
          <View style={styles.swatch}>
            <WindowBar axis={SWATCH_AXIS} bar={SWATCH_BAR} state={state} slim swatch />
          </View>
          <Txt variant="small" tone="muted">
            {LEGEND_LABEL[state]}
          </Txt>
        </View>
      ))}
    </View>
  );
}

const BAR = 10;
const SLIM = 6;

const styles = StyleSheet.create({
  headLabel: { position: "absolute", top: 0, paddingLeft: 3 },
  today: { fontWeight: "600" },
  track: { justifyContent: "center" },
  rail: { position: "absolute", left: 0, right: 0, borderRadius: RADIUS.cell },
  tick: { position: "absolute", top: 2, bottom: 2, width: StyleSheet.hairlineWidth },
  bar: { position: "absolute", borderRadius: RADIUS.cell, overflow: "hidden" },
  outlined: { borderWidth: 1 },
  behind: { position: "absolute", left: 0, top: 0, bottom: 0 },
  openStart: { borderTopLeftRadius: 0, borderBottomLeftRadius: 0, borderLeftWidth: 0 },
  openEnd: { borderTopRightRadius: 0, borderBottomRightRadius: 0, borderRightWidth: 0 },
  now: { position: "absolute", top: 0, bottom: 0, width: 2, marginLeft: -1, borderRadius: RADIUS.pill },
  legend: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: SPACE.m, rowGap: SPACE.xs },
  legendEntry: { flexDirection: "row", alignItems: "center", gap: SPACE.xs },
  swatch: { width: 28 },
});
