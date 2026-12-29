import { addDays, daysInMonth, parseIsoDate, weekday, type IsoDate } from "@studium-autopilot/core";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { textLine, textScale, Txt } from "../primitives/Text";
import { monthName, monthShort, weekdayShort } from "../text/format";
import { concentric, RADIUS } from "../tokens/radius";
import { SPACE, TYPE } from "../tokens/theme";
import { useTheme } from "../tokens/useTheme";
import { chipText, linesHold } from "./chipText";
import { CodeChip } from "./CodeChip";
import { KindDot } from "./EventChip";
import type { MonthEntry } from "./monthLanes";
import { phaseName, type DayPhase } from "./monthPhases";
import { PhaseGround, usePhaseInk } from "./PhaseGround";
import { PlannerKey } from "./PlannerKey";

const ROWS = 31;
const GAP = 3;
/** From this column width on a day has its weekday and its date's name; narrower, the module's code. */
const NAMED = 100;
const ORDER = { exam: 0, deadline: 1, uni: 2, event: 3 } as const;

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
  const column = (width - GAP * (months.length - 1)) / months.length;
  const named = column >= NAMED;
  const byDay = new Map<IsoDate, MonthEntry[]>();
  for (const entry of entries) byDay.set(entry.last, [...(byDay.get(entry.last) ?? []), entry]);
  const sheet = (
    <View style={styles.months}>
      {months.map((first) => {
        const { year, month } = parseIsoDate(first) ?? { year: 2026, month: 1 };
        const days = Array.from({ length: daysInMonth(year, month) }, (_, i) => addDays(first, i));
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
                    dates={(byDay.get(day) ?? []).sort((a, b) => ORDER[a.kind] - ORDER[b.kind])}
                    phase={phaseOn(day)}
                    starts={phaseOn(addDays(day, -1))?.label !== phaseOn(day)?.label || day === first}
                    today={day === today}
                    room={named ? column - 53 : null}
                  />
                </Pressable>
              ))}
            </View>
          </View>
        );
      })}
    </View>
  );
  // A phone's day has no room to name the ground it stands on.
  return named ? (
    sheet
  ) : (
    <View style={styles.keyed}>
      {sheet}
      <PlannerKey />
    </View>
  );
}

function DayLine({
  day,
  dates,
  phase,
  starts,
  today,
  room,
}: {
  day: IsoDate;
  dates: readonly MonthEntry[];
  phase: DayPhase | null;
  /** The phase begins here, or its month does: the day that names it. */
  starts: boolean;
  today: boolean;
  /** For a date's name; null where only a code fits. */
  room: number | null;
}) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const phaseInk = usePhaseInk();
  const must = dates.filter((date) => date.kind !== "event");
  // An optional date gives way to what is due; alone on its day it has its name where there is room for one.
  const [first] = must.length || room === null ? must : dates;
  const more = must.length - 1;
  const variant = room === null ? "mini" : "small";
  const size = TYPE[variant] * textScale(variant, fontScale);
  const name =
    first && room !== null
      ? chipText(first, null, (text) => linesHold(text, { width: room - 12 - (more ? 16 : 0), size }, 1))
      : undefined;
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
        {String(Number(day.slice(8)))}
      </Txt>
      {room !== null ? (
        <Txt variant="small" tone="faint" style={styles.weekday}>
          {weekdayShort(day)}
        </Txt>
      ) : null}
      <View style={styles.dates}>
        {first ? (
          <CodeChip entry={first} {...(name ? { name } : {})} />
        ) : phase && starts && room !== null ? (
          <Txt variant="small" numberOfLines={1} style={{ color: phaseInk(phase) }}>
            {phaseName(phase)}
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
  keyed: { gap: SPACE.s },
  months: { flexDirection: "row", gap: GAP },
  head: { justifyContent: "center" },
  sheet: { borderWidth: StyleSheet.hairlineWidth, borderRadius: RADIUS.control, overflow: "hidden" },
  day: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    paddingHorizontal: 3,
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
  number: { minWidth: 13, textAlign: "right" },
  weekday: { width: 21 },
  past: { opacity: 0.5 },
  dates: { flex: 1, minWidth: 0, justifyContent: "center" },
  dot: { paddingLeft: 3 },
});
