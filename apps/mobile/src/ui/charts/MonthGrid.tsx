import { addDays, type IsoDate } from "@studium-autopilot/core";
import { useRef, useState, type ComponentRef } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View, type LayoutChangeEvent } from "react-native";
import { EventChip, KIND_DOT, KindDot, type ChipKind } from "./EventChip";
import { dayOfMonth, time, twoDigits, weekdayShort } from "../text/format";
import { chipLines, chipText, kindsOn, laneCount, monthWeeks, MOST_LANES, weekHeight, weekLanes, type LanePiece, type MonthEntry, type WeekSizes } from "./monthLanes";
import { bandLabel, phaseLegend, phasesBetween, weekPhases, type DayPhase, type PhaseLegendEntry, type PhasePiece } from "./monthPhases";
import { PHASE_RAIL, PhaseBand, PhaseRail, PhaseSwatch } from "./PhaseBand";
import { Txt } from "../primitives/Text";
import { useTheme } from "../tokens/useTheme";
import { RADIUS } from "../tokens/radius";
import { SPACE, TYPE } from "../tokens/theme";

export interface MonthGridProps {
  year: number;
  month: number;
  today: IsoDate;
  selected: IsoDate;
  entries: readonly MonthEntry[];
  onSelect: (date: IsoDate) => void;
  /** A day's VoiceOver name, from the page: it knows what the day's list holds, which can be more than the grid draws. */
  dayLabel: (date: IsoDate) => string;
  /** Kinds to explain under the grid, drawn in the same shape as the days; only those the grid draws appear. */
  legend?: readonly LegendEntry[];
  /** False where the page puts the legend in the month's head line (`KindLegend`): an iPad's, under the band at rest. */
  legendBelow?: boolean;
  /**
   * The height the page needs under the grid on the first screen (the selected day's line and its first rows): an iPad's month
   * then takes two lanes where three would push them below it (`laneCount`). Without it, three.
   */
  firstScreenRoom?: number;
  /**
   * The phase of the semester a day lies in (an exam period, a time without lectures): a band under the day's number, above
   * the dates (`monthPhases`). Without it, none.
   */
  phaseOn?: (date: IsoDate) => DayPhase | null;
}

/** The gap under every lane. */
const LANE_GAP = 2;
/** The weekday row over the weeks and the legend under them, for the first screen's sum. */
const WEEKDAYS = 18;
const LEGEND = 26;
/** A week is at least this many one-line lanes tall, so a quiet week still reads as a row of days. */
const MIN_LANES = 2;
/** Cells this wide put a single date's time in front of its label. */
const TIMED = 100;
/** A chip's lines at most (`chipText`). */
const LABEL_LINES = 2;
/** What a chip's text loses to the slot's and the chip's padding, its frame or edge, and an event's dot. */
const CHIP_INSET = 22;
/** What a band's name loses to the slot's and the band's padding and its edge (`PhaseBand`). */
const BAND_INSET = 14;
/** Average letter width of small text (12 pt) at the default size, measured in the iPad's chips (6.0–6.3, 12.11.). */
const CHAR = 6.1;
/** A phone's week is the number and the dots under it, so six weeks leave the day's list on the first screen. */
const DOT_GAP = 2;
const PHONE_PAD = 2;
const SLOTS: readonly ChipKind[] = ["exam", "deadline", "uni", "event"];
/** The gap above a phone's phase rail, under the dots. */
const RAIL_GAP = 3;
const noPhase = () => null;

/**
 * A month as a Monday-first grid. Where a cell is wide enough for a title (an iPad): a period as one bar across its days, single
 * dates as chips in their day, each kind in its shape (`EventChip`), "+n" beyond three lanes, or two where three would push the
 * day's list off the first screen (`laneCount`); "+n" lies over its day and opens it on a tap. A label takes two lines at most
 * and never ends in "…": the whole title where it fits, else its name (`chipText`). Narrower
 * (a phone, about 51 pt a day): one dot per kind on the day, each kind in its slot and its shape (`KindDot`), as iOS Calendar
 * does, and the day's list right under the month says what they are; untitled bars and "+5" told a student nothing (iPhone,
 * 11.11.). Today's number sits in a filled accent circle on a trace of the accent; another selected day gets a ring.
 */
export interface LegendEntry {
  kind: ChipKind;
  label: string;
}

/**
 * The kinds named, each in its shape: as chips where the month draws chips (an iPad), as dots where it draws dots. Only the
 * entries of `kinds`, in the legend's order; then the phases the month draws (`phaseLegend`), as bands or rails.
 */
export function KindLegend({ legend, kinds, chips, phases = [] }: { legend: readonly LegendEntry[]; kinds: Iterable<ChipKind>; chips: boolean; phases?: readonly PhaseLegendEntry[] }) {
  const shown = new Set(kinds);
  const entries = legend.filter((entry) => shown.has(entry.kind));
  return entries.length || phases.length ? (
    <View style={styles.legend}>
      {entries.map((entry) => (
        <View key={entry.kind} style={styles.legendEntry}>
          {chips ? (
            <View style={styles.legendChip}>
              <EventChip kind={entry.kind} />
            </View>
          ) : (
            <KindDot kind={entry.kind} />
          )}
          <Txt variant="small" tone="muted">
            {entry.label}
          </Txt>
        </View>
      ))}
      {phases.map((entry) => (
        <View key={entry.label} style={styles.legendEntry}>
          <PhaseSwatch kind={entry.kind} estimated={entry.estimated} thin={!chips} />
          <Txt variant="small" tone="muted">
            {entry.label}
          </Txt>
        </View>
      ))}
    </View>
  ) : null;
}

export function MonthGrid({ year, month, today, selected, entries, onSelect, dayLabel, legend, legendBelow = true, firstScreenRoom, phaseOn = noPhase }: MonthGridProps) {
  const { colors } = useTheme();
  const { fontScale, height: screenHeight } = useWindowDimensions();
  const [width, setWidth] = useState(0);
  const root = useRef<ComponentRef<typeof View>>(null);
  // Where the grid starts on the first screen: measured once, while the page is at its top.
  const [gridTop, setGridTop] = useState<number | null>(null);
  const first = `${year}-${twoDigits(month)}-01`;
  const weeks = monthWeeks(year, month);
  const start = weeks[0] ?? first;
  const cell = width / 7;
  const labelled = cell >= 72;
  // Sizes follow the text size, unchanged at the default one: the day's number and a lane.
  const scale = Math.min(fontScale, 1.6);
  const number = Math.max(24, Math.ceil(17 * Math.min(fontScale, 2)));
  const top = (labelled ? 6 : PHONE_PAD) + number;
  const lane = Math.ceil(16 * scale) + 4;
  const minHeight = top + MIN_LANES * (lane + LANE_GAP) + 4;
  const perLine = (span: number, inset = CHIP_INSET) => Math.max(1, Math.floor((cell * span - inset) / (CHAR * scale)));
  const chipLabel = (entry: MonthEntry, span: number) => {
    const timed = entry.minute !== undefined && entry.last === entry.first && cell >= TIMED;
    const fits = (text: string) => chipLines(text, perLine(span)) <= LABEL_LINES;
    return chipText(entry, timed && entry.minute !== undefined ? time(entry.minute) : null, fits);
  };
  const sizes: WeekSizes = { top, line: Math.ceil(16 * scale), chipPad: 4, gap: LANE_GAP, bottom: 4, minHeight };
  // Each week's phases: on an iPad a band row over the dates' lanes, on a phone a rail under the dots.
  const phases = weeks.map((monday) => weekPhases(monday, phaseOn));
  const bandRoom = (span: number) => ({ perLine: perLine(span, BAND_INSET), width: cell * span - BAND_INSET, size: TYPE.small * scale });
  const named = (p: PhasePiece) => (p.kind === "phase" ? bandLabel(p.phase.label, bandRoom(p.span)) : null);
  // The band row is as tall as its longest name, as a lane is as tall as its chips.
  const phaseRow = (pieces: readonly PhasePiece[]) => Math.max(1, ...pieces.map((p) => named(p)?.lines ?? 1)) * sizes.line + sizes.chipPad + LANE_GAP;
  const railed = phases.some(Boolean);
  const monthHeight = (lanes: number) =>
    weeks.reduce((sum, monday, w) => {
      const band = phases[w];
      const weekSizes = band ? { ...sizes, top: top + phaseRow(band) } : sizes;
      return sum + weekHeight(weekLanes(monday, entries, lanes).rows, (p) => chipLines(chipLabel(p.entry, p.span), perLine(p.span)), weekSizes);
    }, 0);
  const available = firstScreenRoom !== undefined && gridTop !== null ? screenHeight - gridTop - WEEKDAYS - (legendBelow ? LEGEND : 0) - firstScreenRoom : Infinity;
  const lanes = labelled ? laneCount(monthHeight, available) : MOST_LANES;
  const layouts = labelled ? weeks.map((monday) => weekLanes(monday, entries, lanes)) : [];
  const dots = (day: IsoDate) => (labelled ? [] : kindsOn(day, entries));
  // The legend explains only kinds the grid draws.
  const shown = new Set(
    labelled
      ? layouts.flatMap((week) => week.rows.flat().flatMap((piece) => (piece.kind === "entry" ? [piece.entry.kind] : [])))
      : weeks.flatMap((monday) => [0, 1, 2, 3, 4, 5, 6].flatMap((i) => dots(addDays(monday, i)))),
  );
  const shownPhases = phaseLegend(phasesBetween(start, addDays(weeks[weeks.length - 1] ?? start, 6), phaseOn));
  const gap = (p: PhasePiece) => <View key={`g${p.from}`} style={{ flex: p.span }} />;
  const flush = (p: Extract<PhasePiece, { kind: "phase" }>) => [p.continuesLeft ? styles.flushLeft : null, p.continuesRight ? styles.flushRight : null];
  // A band's name whole in up to two lines, or none (`bandLabel`); the selected day's head or list names it whole.
  const band = (p: PhasePiece) =>
    p.kind === "gap" ? (
      gap(p)
    ) : (
      <View key={`p${p.from}`} style={[styles.slot, { flex: p.span }, flush(p)]}>
        <PhaseBand
          kind={p.phase.kind}
          estimated={p.phase.estimated}
          label={named(p)?.label}
          continuesLeft={p.continuesLeft}
          continuesRight={p.continuesRight}
        />
      </View>
    );
  const rail = (p: PhasePiece) =>
    p.kind === "gap" ? (
      gap(p)
    ) : (
      <View key={`p${p.from}`} style={[styles.railSlot, { flex: p.span }, flush(p)]}>
        <PhaseRail kind={p.phase.kind} estimated={p.phase.estimated} continuesLeft={p.continuesLeft} continuesRight={p.continuesRight} />
      </View>
    );
  const piece = (p: LanePiece) => {
    if (p.kind === "gap") return <View key={`g${p.from}`} style={{ flex: p.span }} />;
    if (p.kind === "more")
      return (
        <View key={`m${p.from}`} style={styles.slot}>
          <Txt variant="small" tone="muted" center>
            +{p.count}
          </Txt>
        </View>
      );
    return (
      <View key={`e${p.from}`} style={[styles.slot, { flex: p.span }, p.continuesLeft ? styles.flushLeft : null, p.continuesRight ? styles.flushRight : null]}>
        <EventChip kind={p.entry.kind} label={chipLabel(p.entry, p.span)} continuesLeft={p.continuesLeft} continuesRight={p.continuesRight} />
      </View>
    );
  };
  return (
    <View
      ref={root}
      onLayout={(e: LayoutChangeEvent) => {
        setWidth(e.nativeEvent.layout.width);
        if (gridTop === null) root.current?.measureInWindow((_x, y) => setGridTop(y));
      }}
    >
      <View style={styles.week}>
        {[0, 1, 2, 3, 4, 5, 6].map((i) => (
          <Txt key={i} variant="caps" tone="muted" center style={styles.cell}>
            {weekdayShort(addDays(start, i))}
          </Txt>
        ))}
      </View>
      {weeks.map((monday, w) => {
        const layout = layouts[w];
        const phase = phases[w] ?? null;
        // Lanes after the last one with something in it would only be empty height.
        const used = layout ? layout.rows.reduce((n, row, i) => (row.some((p) => p.kind !== "gap") ? i + 1 : n), 0) : 0;
        return (
          <View
            key={monday}
            style={[
              styles.weekLine,
              { borderTopColor: colors.border },
              { minHeight: labelled ? minHeight : top + DOT_GAP + KIND_DOT + PHONE_PAD + (railed ? RAIL_GAP + PHASE_RAIL + PHONE_PAD : 0) },
            ]}
          >
            {/* The days lie under the lanes over the week's full height and take the taps; the lanes let them through. */}
            <View style={[StyleSheet.absoluteFill, styles.week]}>
              {[0, 1, 2, 3, 4, 5, 6].map((c) => {
                const day = addDays(monday, c);
                const inMonth = day.slice(0, 7) === first.slice(0, 7);
                const isToday = day === today;
                const isSelected = day === selected;
                return (
                  <Pressable
                    key={day}
                    onPress={() => onSelect(day)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    accessibilityLabel={dayLabel(day)}
                    style={[styles.cell, styles.dayCell, { paddingTop: labelled ? 4 : PHONE_PAD }, isToday ? { backgroundColor: colors.todaySoft } : null]}
                  >
                    <View
                      style={[
                        styles.number,
                        isToday ? { backgroundColor: colors.accentText } : isSelected ? [styles.ring, { borderColor: colors.accentText }] : null,
                      ]}
                    >
                      <Txt
                        variant="meta"
                        tone={isSelected ? "accentText" : inMonth ? "text" : "faint"}
                        tabular
                        style={[isSelected || isToday ? styles.bold : null, isToday ? { color: colors.bg } : null]}
                      >
                        {dayOfMonth(day)}
                      </Txt>
                    </View>
                    {labelled ? null : (
                      // Each kind in its own slot and shape, so a dot's place and form say its kind where two colours look alike.
                      <View style={styles.dots}>
                        {SLOTS.map((kind) => (dots(day).includes(kind) ? <KindDot key={kind} kind={kind} /> : <View key={kind} style={styles.emptySlot} />))}
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </View>
            {!labelled && phase ? (
              <View pointerEvents="none" style={[styles.rail, { top: top + DOT_GAP + KIND_DOT + RAIL_GAP }]}>
                {phase.map(rail)}
              </View>
            ) : null}
            {layout ? (
              <View pointerEvents="none" style={[styles.lanes, { paddingTop: top }]}>
                {phase ? <View style={[styles.lane, { minHeight: lane }]}>{phase.map(band)}</View> : null}
                {layout.rows.slice(0, used).map((row, i) => (
                  <View key={i} style={[styles.lane, { minHeight: lane }]}>
                    {row.map(piece)}
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        );
      })}
      {legend && legendBelow ? (
        <View style={styles.legendBelow}>
          <KindLegend legend={legend} kinds={shown} chips={labelled} phases={shownPhases} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  week: { flexDirection: "row" },
  weekLine: { borderTopWidth: StyleSheet.hairlineWidth },
  cell: { flex: 1 },
  dayCell: { borderRadius: RADIUS.day },
  number: { alignSelf: "center", minWidth: 26, minHeight: 24, borderRadius: RADIUS.pill, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
  ring: { borderWidth: 1.5 },
  bold: { fontWeight: "600" },
  lanes: { gap: LANE_GAP, paddingBottom: 4 },
  lane: { flexDirection: "row", alignItems: "flex-start" },
  // Each chip keeps its own height: stretched to the lane's tallest, short ones stood as empty tinted boxes (iPad, 12.11.).
  slot: { flex: 1, paddingHorizontal: 2, alignSelf: "flex-start" },
  flushLeft: { paddingLeft: 0 },
  flushRight: { paddingRight: 0 },
  legend: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: SPACE.m, rowGap: SPACE.xs },
  legendBelow: { marginTop: 6 },
  legendEntry: { flexDirection: "row", alignItems: "center", gap: SPACE.xs },
  legendChip: { width: 22 },
  dots: { flexDirection: "row", justifyContent: "center", gap: 3, marginTop: DOT_GAP, height: KIND_DOT },
  rail: { position: "absolute", left: 0, right: 0, height: PHASE_RAIL, flexDirection: "row" },
  railSlot: { paddingHorizontal: 3 },
  emptySlot: { width: KIND_DOT, height: KIND_DOT },
});
