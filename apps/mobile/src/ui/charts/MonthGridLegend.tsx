import type { IsoDate } from "@studium-autopilot/core";
import { StyleSheet, View } from "react-native";
import { EventChip, KIND_DOT, KindDot, type ChipKind } from "./EventChip";
import type { MonthEntry } from "./monthLanes";
import { type DayPhase, type PhaseLegendEntry } from "./monthPhases";
import { PHASE_RAIL, PhaseSwatch } from "./PhaseBand";
import { Txt } from "../primitives/Text";

import { RADIUS } from "../tokens/radius";
import { SPACE } from "../tokens/theme";

const LANE_GAP = 2;
const DOT_GAP = 2;

export interface LegendEntry {
  kind: ChipKind;
  label: string;
}

/**
 * The kinds named, each in its shape: as chips where the month draws chips (an iPad), as dots where it draws dots. Only the
 * entries of `kinds`, in the legend's order; then the phases the month draws (`phaseLegend`), as bands or rails.
 */
export function KindLegend({
  legend,
  kinds,
  chips,
  phases = [],
}: {
  legend: readonly LegendEntry[];
  kinds: Iterable<ChipKind>;
  chips: boolean;
  phases?: readonly PhaseLegendEntry[];
}) {
  const shown = new Set(kinds);
  const entries = legend.filter((entry) => shown.has(entry.kind));
  return entries.length || phases.length ? (
    <View style={monthGridStyles.legend}>
      {entries.map((entry) => (
        <View key={entry.kind} style={monthGridStyles.legendEntry}>
          {chips ? (
            <View style={monthGridStyles.legendChip}>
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
        <View key={entry.label} style={monthGridStyles.legendEntry}>
          <PhaseSwatch kind={entry.kind} estimated={entry.estimated} thin={!chips} />
          <Txt variant="small" tone="muted">
            {entry.label}
          </Txt>
        </View>
      ))}
    </View>
  ) : null;
}

export const monthGridStyles = StyleSheet.create({
  week: { flexDirection: "row" },
  weekLine: { borderTopWidth: StyleSheet.hairlineWidth },
  cell: { flex: 1 },
  dayCell: { borderRadius: RADIUS.day },
  number: {
    alignSelf: "center",
    minWidth: 26,
    minHeight: 24,
    borderRadius: RADIUS.pill,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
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
