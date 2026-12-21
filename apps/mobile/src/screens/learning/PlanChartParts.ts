/** Types and layout styles for the study-plan weekly bar chart. */
import type { IsoDate, SemesterChart } from "@studium-autopilot/core";
import type { ReactNode } from "react";
import { StyleSheet } from "react-native";

import type { PlanModule } from "../../services/planView";
import { RADIUS, SPACE } from "../../ui/tokens";

export const pct = (share: number) => `${share * 100}%` as const;

export interface PlanChartProps {
  chart: SemesterChart;
  modules: readonly PlanModule[];
  /**
   * The picked week's chapters as rows under the week's line (Lernplan; the plugin's "gewählte Woche" under its chart). Without
   * it the line names them by number ("Kapitel 3, 4"), as on a module's plan, whose weeks follow the chart anyway.
   */
  renderWeek?: (weekIndex: number) => ReactNode;
  /** The chart is the page (Stunden je Woche): its height from the screen's, 40 % on an iPad, 30 % on a phone. */
  tall?: boolean;
  /** At the end of the picked week's line: its time menu (`WeekTimeMenu`), the one for every week. */
  weekAction?: (monday: IsoDate) => ReactNode;
}

/**
 * The weeks from this one to the last exam (`planWeeks`): per week a column of the hours the plans put into it, in the chapter
 * strip's states: understood filled in the done mark, still open an outline, and on this and the next weeks the overdue work to
 * catch up on top in the warning mark (filled, or its outline: `planColours`), 2 pt clear of the week's own hours. Under the
 * weeks each exam with its module's code (`PlanMarks`). Every mark is named where it is: the hours at the gridlines ("4",
 * "8 Std."), "diese Woche" (or "jetzt") and every month at its tick under the axis, "Pause" in a hatched break,
 * "Prüfungsvorbereitung" on a bracket over the weeks after the last chapter; the legend repeats the states. Touching the
 * columns picks a week, framed in the accent; its line under the legend says its dates and, under them on a phone, its hours,
 * what is understood and the catch-up, right over its chapters.
 */
export const planChartStyles = StyleSheet.create({
  stack: { gap: SPACE.s },
  chart: { flexDirection: "row" },
  tick: { position: "absolute", right: SPACE.xs },
  plot: { flex: 1 },
  grid: { position: "absolute", left: 0, right: 0, height: StyleSheet.hairlineWidth },
  band: { position: "absolute", top: 0, borderLeftWidth: 1, borderRightWidth: 1 },
  bandLabel: {
    alignSelf: "center",
    marginTop: SPACE.xs,
    paddingHorizontal: 3,
    borderRadius: RADIUS.cell,
    overflow: "hidden",
  },
  pick: { position: "absolute", top: 0, borderRadius: RADIUS.chip },
  frame: { borderWidth: 2 },
  bracket: { position: "absolute", top: SPACE.xs, flexDirection: "row", alignItems: "center", gap: SPACE.xs },
  bracketEnd: { width: 1, height: 9 },
  bracketLine: { flex: 1, height: 1 },
  columns: { flex: 1, flexDirection: "row", alignItems: "flex-end" },
  column: { flex: 1, height: "100%", justifyContent: "flex-end" },
  top: { borderTopLeftRadius: RADIUS.cell, borderTopRightRadius: RADIUS.cell },
  open: { borderTopWidth: 1.5, borderLeftWidth: 1.5, borderRightWidth: 1.5 },
  outlined: { borderWidth: 1.5 },
  axisLabel: { position: "absolute", top: 2 },
  monthTick: { position: "absolute", top: 0, width: 1, height: 5 },
  week: { marginTop: SPACE.xs, gap: 2 },
  weekLine: { flexDirection: "row", alignItems: "center", gap: SPACE.s, minHeight: 24 },
  title: { flex: 1 },
  titleWide: { flexGrow: 1, flexShrink: 0 },
  grow: { flex: 1 },
  hoursWide: { flexShrink: 1, textAlign: "right" },
});
