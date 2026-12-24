import type { ModuleCode } from "@studium-autopilot/core";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { CATEGORY_EDGE, chipColours, Hatch, RADIUS, SPACE, Txt, useTheme } from "../../ui";
import { planColours } from "./planColours";
import { chipRows, markRows, type BarWeek } from "./planWeeksModel";

/** Under this many points per week an exam is a dot with its code beside it, as in the phone's month. */
const CHIP_MIN = 34;
/** A code's width per letter at the label size (12 pt, 600, tabular), and the dot with the space after it. */
const LETTER = 7.5;
const DOT = 8;

type Mark = { code: ModuleCode; week: number; kind: "exam" | "test" };

/** Whether the weeks are wide enough for a chip with the code (`PlanMarks`); the legend draws the same shape. */
export function namedMarks(unit: number, grow: number): boolean {
  return unit >= CHIP_MIN * grow;
}

/**
 * Each exam under its week, an interim test likewise (`BarWeek.exams`, `tests`): on weeks wide enough a solid chip with the
 * module's code (an interim test a teaching chip with its edge), centred on its week; on narrow ones (a phone) a dot, an interim
 * test a square, with the code beside it (`markRows`). Stacked where two would touch.
 */
export function PlanMarks({
  weeks,
  unit,
  width,
  grow,
}: {
  weeks: readonly BarWeek[];
  unit: number;
  width: number;
  grow: number;
}) {
  const theme = useTheme();
  const exam = chipColours(theme.look, "exam");
  const test = chipColours(theme.look, "uni");
  const examDot = planColours(theme.look).exam;
  const marks: Mark[] = weeks.flatMap((week, i) => [
    ...week.exams.map((code) => ({ code, week: i, kind: "exam" as const })),
    ...week.tests.map((code) => ({ code, week: i, kind: "test" as const })),
  ]);
  if (!marks.length || width <= 0) return null;
  const named = namedMarks(unit, grow);
  // A chip as wide as a week less the gap between chips, so neighbouring weeks share a row.
  const chip = { width: Math.min(unit - 3, 64), height: Math.round(18 * grow) };
  const placed = named
    ? chipRows(
        marks.map((m) => m.week),
        unit,
        chip.width,
        width,
      ).map((p) => ({ ...p, flipped: false }))
    : markRows(
        marks.map((m) => m.week),
        marks.map((m) => DOT + SPACE.xs + m.code.length * LETTER * grow),
        unit,
        width,
        DOT,
      );
  const line = named ? chip.height : Math.round(16 * grow);
  return (
    <View style={{ height: (Math.max(...placed.map((p) => p.row)) + 1) * (line + 3) }}>
      {marks.map((mark, i) => {
        const colours = mark.kind === "exam" ? exam : test;
        const { left, row, flipped } = placed[i]!;
        const key = `${mark.kind}-${mark.code}-${mark.week}`;
        if (named) {
          return (
            <View
              key={key}
              style={[
                styles.chip,
                { left, top: row * (line + 3), width: chip.width, height: chip.height, backgroundColor: colours.fill },
                mark.kind === "test" ? { borderLeftWidth: CATEGORY_EDGE, borderLeftColor: colours.mark } : null,
              ]}
            >
              <Txt variant="label" tabular fit style={{ color: colours.text }}>
                {mark.code}
              </Txt>
            </View>
          );
        }
        // The phone month's shapes: an exam a filled dot, an interim test a square in the teaching mark; the code beside it.
        const shape = (
          <View
            style={[
              styles.dot,
              mark.kind === "exam"
                ? { backgroundColor: examDot, borderRadius: DOT / 2 }
                : { backgroundColor: test.mark },
            ]}
          />
        );
        return (
          <View
            key={key}
            style={[
              styles.mark,
              { left, top: row * (line + 3), height: line, flexDirection: flipped ? "row-reverse" : "row" },
            ]}
          >
            {shape}
            <Txt variant="label" tabular>
              {mark.code}
            </Txt>
          </View>
        );
      })}
    </View>
  );
}

/**
 * The chart's legend, the states and marks drawn as in the chart: verstanden (when a week has any), offen, nachholen (when a week
 * catches up), Prüfung and Zwischentest in the shape the marks take, Pause where the word didn't fit in its band.
 */
export function PlanLegend({
  done,
  late,
  exams,
  tests,
  named,
  pause,
}: {
  done: boolean;
  late: boolean;
  exams: boolean;
  tests: boolean;
  named: boolean;
  pause: boolean;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const marks = planColours(theme.look);
  const exam = chipColours(theme.look, "exam");
  const test = chipColours(theme.look, "uni");
  return (
    <View style={styles.legend}>
      {done ? <Entry mark={<StateSwatch state="understood" />} text="verstanden" /> : null}
      <Entry mark={<View style={[styles.swatch, styles.open, { borderColor: marks.open }]} />} text="offen" />
      {late ? <Entry mark={<StateSwatch state="overdue" />} text="nachholen" /> : null}
      {exams ? (
        <Entry
          mark={
            <View
              style={
                named
                  ? [styles.chipSwatch, { backgroundColor: exam.fill }]
                  : [styles.swatch, { backgroundColor: marks.exam, borderRadius: RADIUS.pill }]
              }
            />
          }
          text="Prüfung"
        />
      ) : null}
      {tests ? (
        <Entry
          mark={
            <View
              style={
                named
                  ? [
                      styles.chipSwatch,
                      { backgroundColor: test.fill, borderLeftWidth: CATEGORY_EDGE, borderLeftColor: test.mark },
                    ]
                  : [styles.swatch, { backgroundColor: test.mark }]
              }
            />
          }
          text="Zwischentest"
        />
      ) : null}
      {pause ? (
        <Entry
          mark={
            <View style={[styles.swatch, styles.pauseSwatch, { borderColor: colors.borderStrong }]}>
              <Hatch colour={colors.borderStrong} step={4} />
            </View>
          }
          text="Pause"
        />
      ) : null}
    </View>
  );
}

/**
 * The module bars' legend in one line: understood, overdue and the plan's mark (`ModuleBars`), drawn as the bars draw them, so
 * no colour needs a name (in dark, overdue is an outline).
 */
export function BarsLegend() {
  const { colors } = useTheme();
  return (
    <View
      style={styles.legend}
      accessible
      accessibilityLabel="Legende: verstanden, überfällig, Strich für den Plan bis heute"
    >
      <Entry mark={<StateSwatch state="understood" />} text="verstanden" />
      <Entry mark={<StateSwatch state="overdue" />} text="überfällig" />
      <Entry mark={<View style={[styles.target, { backgroundColor: colors.text }]} />} text="Plan bis heute" />
    </View>
  );
}

function StateSwatch({ state }: { state: "understood" | "overdue" }) {
  const marks = planColours(useTheme().look);
  const outlined = state === "overdue" && marks.overdueOutlined;
  return (
    <View
      style={[
        styles.swatch,
        outlined ? [styles.open, { borderColor: marks.overdue }] : { backgroundColor: marks[state] },
      ]}
    />
  );
}

function Entry({ mark, text }: { mark: ReactNode; text: string }) {
  return (
    <View style={styles.entry}>
      <View style={styles.swatchBox}>{mark}</View>
      <Txt variant="small" tone="muted">
        {text}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    position: "absolute",
    borderRadius: RADIUS.chip,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 3,
  },
  mark: { position: "absolute", alignItems: "center", gap: SPACE.xs },
  dot: { width: DOT, height: DOT },
  legend: { flexDirection: "row", flexWrap: "wrap", columnGap: SPACE.m, rowGap: SPACE.xs },
  entry: { flexDirection: "row", alignItems: "center", gap: 5 },
  swatchBox: { minWidth: 12, height: 12, alignItems: "center", justifyContent: "center" },
  swatch: { width: 10, height: 10, borderRadius: RADIUS.mark },
  open: { borderWidth: 1.5 },
  // The plan's line across the bars, as thick as there.
  target: { width: 3, height: 12 },
  pauseSwatch: { borderWidth: 1, overflow: "hidden" },
  chipSwatch: { width: 16, height: 10, borderRadius: RADIUS.mark },
});
