import { addDays, daysInMonth, parseIsoDate, weekday, type IsoDate } from "@studium-autopilot/core";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { textLine, textScale, Txt } from "../primitives/Text";
import { monthName, monthShort, weekdayShort } from "../text/format";
import { textWidth } from "../text/textWidth";
import { concentric, RADIUS } from "../tokens/radius";
import { TYPE } from "../tokens/theme";
import { useTheme } from "../tokens/useTheme";
import { chipText, linesHold } from "./chipText";
import { CodeChip } from "./CodeChip";
import { KindDot } from "./EventChip";
import type { MonthEntry } from "./monthLanes";
import { phaseNameDays, type DayPhase } from "./monthPhases";
import { PhaseGround, usePhaseInk } from "./PhaseGround";
import { leadOf, plannerDays } from "./plannerDays";
import { useCodeReader } from "./useCodeReader";

const ROWS = 31;
const GAP = 3;
/** From this column width on a day has its weekday and its date's name; narrower, the module's code. */
const NAMED = 100;
const MONTHS = 6;
/** What the day's number, its weekday and the paddings take of a named column. */
const BESIDE = 53;

/** A day's line: from its edges, between its parts, and its number at least. */
const PAD = 3;
const BETWEEN = 2;
const NUMBER = 13;

const columnOf = (width: number) => (width - GAP * (MONTHS - 1)) / MONTHS;

/** Whether a sheet `width` wide names its dates and grounds; a phone's needs the key (`PlannerKey`) under it. */
export const plannerNames = (width: number) => columnOf(width) >= NAMED;

export function plannerHeight(row: number, fontScale: number): number {
  return Math.ceil(textLine("section", fontScale)) + 8 + ROWS * row;
}

/**
 * The semester on one sheet, as the planner on a student's wall: six months side by side, a line per day. Every deadline and exam
 * stands on its day, weekends and days without lectures on their own ground, so the crowded weeks and the exam period show at
 * one look. A tap opens the day.
 */
export function SemesterPlanner({
  months,
  entries,
  today,
  phaseOn,
  onSelect,
  dayLabel,
  width,
  row,
}: {
  /** The first days of the six months. */
  months: readonly IsoDate[];
  entries: readonly MonthEntry[];
  today: IsoDate;
  phaseOn: (day: IsoDate) => DayPhase | null;
  onSelect: (day: IsoDate) => void;
  dayLabel: (day: IsoDate) => string;
  width: number;
  /** A day's height. */
  row: number;
}) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const column = columnOf(width);
  const named = plannerNames(width);
  const codeOf = useCodeReader(entries);
  const room = named ? column - BESIDE : null;
  const line = { width: column - BESIDE, size: TYPE.small * textScale("small", fontScale) };
  const last = months[months.length - 1] ?? today;
  const byDay = plannerDays(entries, months[0] ?? today, addDays(last, 30));
  return (
    <View style={styles.months}>
      {months.map((first) => {
        const { year, month } = parseIsoDate(first) ?? { year: 2026, month: 1 };
        const days = Array.from({ length: daysInMonth(year, month) }, (_, i) => addDays(first, i));
        const names = phaseNameDays(
          days,
          phaseOn,
          (text) => linesHold(text, line, 1),
          (day) => !byDay.has(day),
        );
        return (
          <View key={first} style={{ width: column }}>
            <View style={[styles.head, { height: Math.ceil(textLine("section", fontScale)) + 8 }]}>
              <Txt variant="section" numberOfLines={1} center={!named}>
                {named ? monthName(month) : monthShort(month)}
              </Txt>
            </View>
            <View style={[styles.sheet, { backgroundColor: colors.card, borderColor: colors.border }]}>
              {days.map((day) => (
                <Pressable
                  key={day}
                  onPress={() => onSelect(day)}
                  accessibilityRole="button"
                  accessibilityLabel={dayLabel(day)}
                  style={[
                    styles.day,
                    { height: row },
                    weekday(day) === 1 ? { borderTopColor: colors.borderStrong } : { borderTopColor: colors.border },
                    weekday(day) > 5 ? { backgroundColor: colors.surface2 } : null,
                    day < today ? styles.past : null,
                  ]}
                >
                  <DayLine
                    day={day}
                    dates={byDay.get(day) ?? []}
                    phase={phaseOn(day)}
                    phaseName={names.get(day)}
                    goesOn={day !== first && isPeriodFrom(byDay, addDays(day, -1), day, named)}
                    today={day === today}
                    room={room}
                    column={column}
                    codeOf={codeOf}
                  />
                </Pressable>
              ))}
            </View>
          </View>
        );
      })}
    </View>
  );
}

/** Whether `day` draws the same date as the day before it. */
function isPeriodFrom(
  byDay: ReadonlyMap<IsoDate, readonly MonthEntry[]>,
  before: IsoDate,
  day: IsoDate,
  named: boolean,
): boolean {
  const lead = leadOf(byDay.get(day) ?? [], named);
  return lead !== undefined && leadOf(byDay.get(before) ?? [], named)?.id === lead.id;
}

const NO_BREAK_SPACE = String.fromCharCode(0xa0);

function DayLine({
  day,
  dates,
  phase,
  phaseName,
  goesOn,
  today,
  room,
  column,
  codeOf,
}: {
  day: IsoDate;
  dates: readonly MonthEntry[];
  phase: DayPhase | null;
  /** What this day writes of its phase's name (`phaseNameDays`). */
  phaseName: string | undefined;
  /** Its date is the one of the day above, whose line names it: "Orientierungswochen" stood eleven times under itself. */
  goesOn: boolean;
  today: boolean;
  /** For a date's name; null where only a code fits. */
  room: number | null;
  column: number;
  /** What a chip of a width says of a date's code. */
  codeOf: (entry: MonthEntry, width: number) => string | null;
}) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const phaseInk = usePhaseInk();
  const first = leadOf(dates, room !== null);
  // Whatever the day draws, a name, a code or an optional date's mark, stands for one of its dates.
  const more = dates.length - 1;
  const variant = room === null ? "mini" : "small";
  const size = TYPE[variant] * textScale(variant, fontScale);
  const name =
    first && room !== null
      ? goesOn
        ? NO_BREAK_SPACE
        : chipText(first, null, (text) => linesHold(text, { width: room - 12 - (more ? 16 : 0), size }, 1))
      : undefined;
  const number = String(Number(day.slice(8)));
  const wide = (text: string) => textWidth(text, "semibold", size);
  // What stands beside a code leaves it less than the column, most of all "+1" at a large text size.
  const beside = 2 * PAD + Math.max(NUMBER, wide(number)) + BETWEEN + (more > 0 ? wide(`+${more}`) + BETWEEN : 0);
  return (
    <>
      {phase && weekday(day) < 6 ? <PhaseGround phase={phase} /> : null}
      {today ? (
        <View style={[styles.today, { borderColor: colors.accentText, backgroundColor: colors.accentSoft }]} />
      ) : null}
      <Txt
        variant={variant}
        weight={today ? "semibold" : undefined}
        tabular
        tone={today ? "text" : weekday(day) > 5 ? "faint" : "muted"}
        style={styles.number}
      >
        {number}
      </Txt>
      {room !== null ? (
        <Txt variant="small" tone="faint" style={styles.weekday}>
          {weekdayShort(day)}
        </Txt>
      ) : null}
      <View style={styles.dates}>
        {first ? (
          <CodeChip entry={first} code={codeOf(first, column - beside)} {...(name ? { name } : {})} />
        ) : phase && phaseName && room !== null ? (
          <Txt variant="small" numberOfLines={1} style={{ color: phaseInk(phase) }}>
            {phaseName}
          </Txt>
        ) : dates.length ? (
          <View style={styles.dot}>
            <KindDot kind="event" />
          </View>
        ) : null}
      </View>
      {more > 0 ? (
        <Txt variant={variant} tone="muted">
          {`+${more}`}
        </Txt>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  months: { flexDirection: "row", gap: GAP },
  head: { justifyContent: "center" },
  sheet: { borderWidth: StyleSheet.hairlineWidth, borderRadius: RADIUS.control, overflow: "hidden" },
  day: {
    flexDirection: "row",
    alignItems: "center",
    gap: BETWEEN,
    paddingHorizontal: PAD,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  today: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    borderWidth: 1.5,
    borderRadius: concentric(RADIUS.control, 1),
  },
  number: { minWidth: NUMBER, textAlign: "right" },
  weekday: { width: 21 },
  past: { opacity: 0.5 },
  dates: { flex: 1, minWidth: 0, justifyContent: "center" },
  dot: { paddingLeft: 3 },
});
