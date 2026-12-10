import type { IsoDate, SemesterWeeks, WeekPosition } from "@studium-autopilot/core";
import { Fragment } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { Card } from "../../ui/Card";
import { Txt, textScale } from "../../ui/Text";
import { useLayout } from "../../ui/useLayout";
import { enclosing } from "../../ui/radius";
import { RADIUS, SPACE, TYPE } from "../../ui/theme";
import { useTheme } from "../../ui/useTheme";
import { WeekBox } from "../../ui/WeekBox";
import { semesterStrip, type StripKind, type StripWeek } from "./semesterStrip";
import { stripColours } from "./stripColours";
import { semesterValue } from "./TodayTiles";
import { joinParts } from "../../ui/format";
import { capsHeadBeside } from "../../ui/capsHead";

const LABEL: Readonly<Record<StripKind, string>> = { lecture: "Vorlesungszeit", break: "Pause", exam: "Prüfungen", free: "vorlesungsfrei" };
/** On a phone the legend is one line: shorter words, "ca." for an estimated exam period. */
const SHORT_LABEL: Readonly<Record<StripKind, string>> = { lecture: "Vorlesung", break: "Pause", exam: "Prüfungen", free: "frei" };
const STRIP_LABEL = "Semesterverlauf";
const CELL = 18;
const COMPACT_CELL = 14;
/** This week's cell reaches this far above and below the others. */
const NOW_RISE = 3;
/** This week's ring and the gap of card colour between it and the fill. */
const NOW_RING = 2;
const NOW_GAP = 1.5;

/**
 * Heute's semester strip (Philip, 11.11.: "so etwas wie die Semesterfortschrittsanzeige im Dashboard"): one cell per calendar
 * week of the semester, drawn as `stripColours` says (the kinds part by brightness, then hue; the weeks behind differ from the
 * ones ahead), this week taller with a ring in the text colour on a gap of card colour. In iPad landscape the header says
 * what the semester tile said, which the strip replaces there: the semester and study semester left, the week or phase right.
 * `compact` (iPhone, under the tiles, as on Obsidian's phone dashboard): "Semesterverlauf" and "Woche 5 / 16 · noch 87 Tage"
 * over the cells, the legend in one line under them; the line goes under "Semesterverlauf" where the two don't fit side by side
 * (`capsHeadBeside`: the accessibility text sizes).
 */
export function SemesterStripCard({ weeks, position, studySemester, today, compact }: { weeks: SemesterWeeks; position: WeekPosition; studySemester: number | null; today: IsoDate; compact?: boolean }) {
  const theme = useTheme();
  const { colors } = theme;
  const { width, margin, pad } = useLayout();
  const { fontScale } = useWindowDimensions();
  const strip = semesterStrip(weeks, today);
  const where = semesterValue(position, today);
  const palette = stripColours(theme.look, { lecture: theme.eventKinds.uni, exam: theme.eventKinds.exam, neutral: colors.muted });
  const cell = compact ? COMPACT_CELL : CELL;
  const drawn = (week: StripWeek) => palette[week.past ? "behind" : "ahead"][week.kind];
  const title = joinParts(weeks.semester.name, studySemester ? `${studySemester}. FS` : null);
  // The lecture weeks behind are drawn apart from the ones ahead (review o1: a second green the legend didn't name). An iPad's
  // legend says "vorbei"; a phone's one line has no room for it, so its Vorlesung swatch shows both, the weeks behind first.
  const past = strip.weeks.some((week) => week.kind === "lecture" && week.past);
  const legend = (
    <View style={[styles.legend, compact ? styles.legendCompact : null]}>
      {strip.kinds.map((kind) => (
        <Fragment key={kind}>
          <View style={styles.entry}>
            {kind === "lecture" && past && compact ? (
              <WeekBox look={palette.behind.lecture} style={[styles.swatch, styles.split]}>
                <View style={styles.half} />
                <WeekBox look={palette.ahead.lecture} style={styles.half} />
              </WeekBox>
            ) : (
              <WeekBox look={palette.ahead[kind]} style={styles.swatch} />
            )}
            <Txt variant="small" tone="muted">
              {kind === "exam" && strip.examEstimated ? (compact ? `${SHORT_LABEL.exam} (ca.)` : `${LABEL.exam} (geschätzt)`) : (compact ? SHORT_LABEL : LABEL)[kind]}
            </Txt>
          </View>
          {kind === "lecture" && past && !compact ? (
            <View style={styles.entry}>
              <WeekBox look={palette.behind.lecture} style={styles.swatch} />
              <Txt variant="small" tone="muted">
                vorbei
              </Txt>
            </View>
          ) : null}
        </Fragment>
      ))}
      <View style={styles.entry}>
        <View style={[styles.swatch, styles.ringSwatch, { borderColor: colors.text }]} />
        <Txt variant="small" tone="muted">
          {strip.nextWeek ? "nächste Woche" : compact ? "jetzt" : "diese Woche"}
        </Txt>
      </View>
    </View>
  );
  const cells = (
    <View style={[styles.weeks, { height: cell + 2 * NOW_RISE }]} accessible accessibilityLabel={`Semesterverlauf ${title}: ${where.value}, ${where.sub}`}>
      {strip.weeks.map((week) =>
        week.now ? (
          <View key={week.monday} style={[styles.now, { borderColor: colors.text, backgroundColor: colors.card }]}>
            <WeekBox look={drawn(week)} style={styles.fill} />
          </View>
        ) : (
          <WeekBox key={week.monday} look={drawn(week)} style={[styles.week, { height: cell }]} />
        ),
      )}
    </View>
  );
  if (compact) {
    // The study semester stands beside Heute's title; the week and the days left say the rest.
    const meta = joinParts(where.value, where.sub.replace(/ Vorlesungen$/, ""));
    // The card spans the page: the window less the page's margins and the card's padding and frame.
    const room = width - 2 * margin - 2 * pad - 2 * StyleSheet.hairlineWidth;
    const beside = capsHeadBeside({ label: STRIP_LABEL, meta, room, labelSize: TYPE.caps * textScale("caps", fontScale), metaSize: TYPE.meta * textScale("meta", fontScale) });
    return (
      <Card style={styles.compactCard}>
        {/* The label never gives up its width; beside it, a line the estimate thought shorter wraps between its words. */}
        <View style={beside ? styles.head : styles.stacked}>
          <Txt variant="caps" tone="muted" style={beside ? styles.label : null}>
            {STRIP_LABEL}
          </Txt>
          <Txt variant="meta" tone="text" tabular style={beside ? styles.shrink : null}>
            {meta}
          </Txt>
        </View>
        {cells}
        {legend}
      </Card>
    );
  }
  return (
    <Card style={styles.card}>
      <View style={styles.head}>
        <Txt variant="label" tone="muted">
          {title}
        </Txt>
        <View style={styles.grow}>{legend}</View>
        <Txt variant="meta" tone="text" tabular>
          {joinParts(where.value, where.sub)}
        </Txt>
      </View>
      {cells}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { paddingVertical: SPACE.m },
  compactCard: { paddingVertical: SPACE.s + 2, gap: SPACE.xs + 2 },
  head: { flexDirection: "row", alignItems: "center", gap: SPACE.l },
  grow: { flex: 1 },
  label: { flexGrow: 1, flexShrink: 0 },
  shrink: { flexShrink: 1 },
  stacked: { gap: SPACE.xs },
  legend: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: SPACE.m, rowGap: SPACE.xs },
  legendCompact: { columnGap: SPACE.s + 2 },
  entry: { flexDirection: "row", alignItems: "center", gap: 4 },
  swatch: { width: 10, height: 10, borderRadius: RADIUS.mark, overflow: "hidden" },
  split: { flexDirection: "row", width: 14 },
  half: { flex: 1 },
  ringSwatch: { borderWidth: 2 },
  weeks: { flexDirection: "row", alignItems: "center", gap: 3 },
  week: { flex: 1, borderRadius: RADIUS.cell, overflow: "hidden" },
  // This week: taller, a ring in the text colour, a gap of card colour between ring and fill.
  // Concentric: the ring runs round the fill at one distance, at the corners too.
  now: { flex: 1, alignSelf: "stretch", borderRadius: enclosing(RADIUS.mark, NOW_RING + NOW_GAP), borderWidth: NOW_RING, padding: NOW_GAP },
  fill: { flex: 1, borderRadius: RADIUS.mark, overflow: "hidden" },
});
