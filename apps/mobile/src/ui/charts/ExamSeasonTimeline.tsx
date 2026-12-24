import { daysBetween, type IsoDate } from "@studium-autopilot/core";
import { useMemo, useState, type ReactNode } from "react";
import { StyleSheet, View, type LayoutChangeEvent, type ViewStyle } from "react-native";
import { examColours, seasonLabel, type ExamSeason } from "./examSeason";
import { monthShort } from "../text/format";
import { axisLabels } from "./seasonAxis";
import {
  bandOut,
  drawnMarks,
  LANE_GAPS,
  laneBoxes,
  laneName,
  lineLayers,
  packLanes,
  SEASON_SIZES as SIZES,
  seasonLanes,
  type SeasonLane,
} from "./seasonLanes";
import { LaneGround, LaneMarks, pct } from "./SeasonLaneView";
import { SeasonLegend } from "./SeasonLegend";
import { Txt } from "../primitives/Text";
import { SPACE } from "../tokens/theme";
import { useLayout } from "../tokens/useLayout";
import { useTheme } from "../tokens/useTheme";

/** Between a lane's name and its marks. */
const NAME_GAP = 2;
/** A name's ground of the card's colour reaches this far past its text, so the lines behind it stop short of the letters. */
const HALO = 4;
/** A month's name stands this far right of its hairline. */
const MONTH_INSET = 4;
/** Today's line, and the card's colour either side of it where it crosses a bar or band. */
const TODAY = 1.5;
const TODAY_EDGE = 1;

/**
 * A label's size as laid out. Only its size: where it stands follows from it (`nameLeft`), and the web reports a label's layout
 * again only when its size changes, so a place taken from it went stale when the window changed width (two names overlapped).
 */
type Measured = Readonly<Record<string, { width: number; height: number }>>;
/** A line of names before they are measured. */
const NAME_LINE = 16;

/**
 * The exam season on one time axis (the plugin's "Klausurzeit"), its lanes in time order (`seasonLanes`): each exam period's
 * registration windows (amber bars), tied by a hairline to its band, its exam days as dots on the band, and what lies outside the
 * periods where it falls. Lanes share a line where their names and marks leave room (`packLanes`), so the card stays short. Today
 * is one line from the top to the months' line, "heute" under it, beside the month names or below them, which never move or go
 * (`axisLabels`); the marks stand on it. The legend names what is drawn, each in the shape it has. Names and labels are placed by
 * a spacer that gives way at the card's end (`AtLeft`) and measured, so a name ends inside the card and the lines are packed
 * from the names' drawn widths, not a guess; until then each lane has a line of its own.
 */
export function ExamSeasonTimeline({
  season,
  today,
  showSemester,
}: {
  season: ExamSeason;
  today: IsoDate;
  showSemester: boolean;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const c = examColours(theme);
  const { regular } = useLayout();
  const [width, setWidth] = useState(0);
  const sizes = { ...(regular ? SIZES.tablet : SIZES.phone) };
  sizes.out = bandOut(sizes, width / (daysBetween(season.from, season.to) + 1));
  const [measured, setMeasured] = useState<Measured>({});
  const lanes = useMemo(() => seasonLanes(season, today), [season, today]);
  const names = lanes.map((lane) => laneName(lane, showSemester));
  const measure = (key: string) => (e: LayoutChangeEvent) => {
    const { width: w, height: h } = e.nativeEvent.layout;
    setMeasured((all) =>
      all[key]?.width === w && all[key]?.height === h ? all : { ...all, [key]: { width: w, height: h } },
    );
  };
  const at = (key: string) => measured[key] ?? { width: 0, height: 0 };
  const nameKey = (lane: SeasonLane) => `name-${lane.key}`;
  const drawn = new Map(lanes.map((lane) => [lane, drawnMarks(lane, width, sizes.dot + 2 * sizes.halo)]));

  // Lines: before the names are measured each lane takes a line of its own.
  const ready = width > 0 && lanes.every((lane, i) => !names[i] || measured[nameKey(lane)]);
  const reach = Math.max(sizes.dot / 2 + sizes.halo, sizes.out);
  const lineOf = ready
    ? packLanes(
        laneBoxes(
          lanes,
          width,
          reach,
          lanes.map((lane, i) => (names[i] ? at(nameKey(lane)).width : null)),
          HALO,
        ),
        LANE_GAPS,
      )
    : lanes.map((_, i) => i);
  const lines = lanes.reduce<SeasonLane[][]>((all, lane, i) => {
    (all[lineOf[i] ?? i] ??= []).push(lane);
    return all;
  }, []);

  const monthKey = (m: { year: number; month: number }) => `month-${m.year}-${m.month}`;
  const axis = axisLabels(season.months, season.today, width, {
    month: (m) => at(monthKey(m)).width,
    today: at("today").width,
    inset: MONTH_INSET,
    gap: SPACE.xs,
  });
  const axisHeight = at("today").height;
  const axisRows = axis.todayRow + 1;
  const label = [seasonLabel(season), ...names.flatMap((n) => (n ? [n.name + (n.rest ?? "")] : []))].join(", ");
  const todayLine = (key: string): ReactNode => (
    <View
      key={key}
      style={[
        styles.todayEdge,
        {
          left: pct(season.today),
          width: TODAY + 2 * TODAY_EDGE,
          marginLeft: -(TODAY / 2 + TODAY_EDGE),
          backgroundColor: colors.card,
        },
      ]}
    >
      <View style={[styles.todayLine, { width: TODAY, backgroundColor: colors.accentText }]} />
    </View>
  );

  return (
    <View style={styles.wrap}>
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} accessible accessibilityLabel={label}>
        {/* Behind everything: the months' hairlines and today's line, down to the months' line. */}
        <View style={[styles.behind, { bottom: axisRows * axisHeight }]}>
          {season.months
            .filter((m) => m.line)
            .map((m) => (
              <View key={monthKey(m)} style={[styles.monthLine, { left: pct(m.at), backgroundColor: colors.border }]} />
            ))}
          {todayLine("today")}
        </View>
        <View style={{ gap: sizes.line }}>
          {lines.map((line, index) => {
            const named = line.filter((lane) => names[lanes.indexOf(lane)]);
            const nameHeight = named.length
              ? Math.max(...named.map((lane) => at(nameKey(lane)).height || NAME_LINE))
              : 0;
            const top = nameHeight ? nameHeight + NAME_GAP : 0;
            return (
              <View key={line.map((lane) => lane.key).join("+") || index} style={{ height: top + sizes.band }}>
                {width
                  ? named.map((lane) => {
                      const n = names[lanes.indexOf(lane)]!;
                      return (
                        <AtLeft
                          key={lane.key}
                          left={(lane.period?.from ?? lane.from) * width}
                          onLayout={measure(nameKey(lane))}
                          style={styles.nameRow}
                        >
                          <View style={[styles.name, { backgroundColor: colors.card }]}>
                            <LaneNameText name={n.name} rest={n.rest} />
                          </View>
                        </AtLeft>
                      );
                    })
                  : null}
                <View style={[styles.marks, { top, height: sizes.band }]}>
                  {lineLayers(line).map((layer) =>
                    layer.kind === "today" ? (
                      todayLine("today")
                    ) : layer.kind === "ground" ? (
                      <LaneGround key={`ground-${layer.lane.key}`} lane={layer.lane} sizes={sizes} colours={c} />
                    ) : (
                      <LaneMarks
                        key={`marks-${layer.lane.key}`}
                        marks={drawn.get(layer.lane) ?? []}
                        sizes={sizes}
                        colours={c}
                      />
                    ),
                  )}
                </View>
              </View>
            );
          })}
        </View>
        <View style={[styles.axis, { minHeight: axisRows * axisHeight }]}>
          {width
            ? axis.months.map(({ month: m, left }) => (
                <AtLeft key={monthKey(m)} left={left} onLayout={measure(monthKey(m))}>
                  <Txt variant="small" tone="muted" numberOfLines={1}>
                    {monthShort(m.month)}
                  </Txt>
                </AtLeft>
              ))
            : null}
          {width ? (
            <AtLeft left={axis.todayLeft} onLayout={measure("today")} style={{ top: axis.todayRow * axisHeight }}>
              <Txt variant="label" tone="accentText" numberOfLines={1}>
                heute
              </Txt>
            </AtLeft>
          ) : null}
        </View>
      </View>
      <SeasonLegend lanes={lanes} marks={lanes.flatMap((lane) => drawn.get(lane) ?? [])} sizes={sizes} />
    </View>
  );
}

/**
 * A label at `left` points in its row, moved left as far as it must to end inside it: a spacer that gives way. Its own layout
 * reports where it stands.
 */
function AtLeft({
  left,
  onLayout,
  style,
  children,
}: {
  left: number;
  onLayout: (e: LayoutChangeEvent) => void;
  style?: ViewStyle;
  children: ReactNode;
}) {
  return (
    <View style={[styles.row, style]} pointerEvents="none">
      <View style={[styles.spacer, { width: Math.max(0, left) }]} />
      <View style={styles.placed} onLayout={onLayout}>
        {children}
      </View>
    </View>
  );
}

/** "Haupttermin" in the label's weight, " · 5 Prüfungen" muted after it. */
function LaneNameText({ name, rest }: { name: string; rest: string | null }) {
  return (
    <Txt variant="label" tone="text" tabular>
      {name}
      {rest ? (
        <Txt variant="small" tone="muted">
          {rest}
        </Txt>
      ) : null}
    </Txt>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: SPACE.s },
  row: { position: "absolute", top: 0, left: 0, right: 0, flexDirection: "row" },
  spacer: { flexShrink: 1, minWidth: 0 },
  placed: { flexShrink: 0, maxWidth: "100%" },
  // The names' row reaches HALO past the chart, so a name's ground can stand at its edge with its text on the edge.
  nameRow: { left: -HALO, right: -HALO },
  behind: { position: "absolute", left: 0, right: 0, top: 0 },
  monthLine: { position: "absolute", top: 0, bottom: 0, width: StyleSheet.hairlineWidth },
  todayEdge: { position: "absolute", top: 0, bottom: 0, alignItems: "center" },
  // Square ends: the line is drawn again in each lane, and rounded ends notched it there.
  todayLine: { flex: 1 },
  name: { paddingHorizontal: HALO },
  marks: { position: "absolute", left: 0, right: 0 },
  axis: { marginTop: SPACE.xs },
});
