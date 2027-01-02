import { addDays, type IsoDate } from "@studium-autopilot/core";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { textLine, textScale, Txt } from "../primitives/Text";
import { dayOfMonth, weekdayShort } from "../text/format";
import { concentric, RADIUS } from "../tokens/radius";
import { SPACE, TYPE } from "../tokens/theme";
import { useTheme } from "../tokens/useTheme";
import { linesHold } from "./chipText";
import { CodeChip } from "./CodeChip";
import { DayNumber } from "./DayNumber";
import { KindDot } from "./EventChip";
import { lanesIn, LaneRows } from "./LaneRows";
import { monthWeeks, type MonthEntry } from "./monthLanes";
import { phaseNameDays, type DayPhase } from "./monthPhases";
import { PhaseGround, usePhaseInk } from "./PhaseGround";
import { useCodeReader } from "./useCodeReader";

export interface MonthGridProps {
  year: number;
  month: number;
  today: IsoDate;
  selected: IsoDate;
  entries: readonly MonthEntry[];
  onSelect: (date: IsoDate) => void;
  /** A day's VoiceOver name, from the page: it knows what the day's list holds, which can be more than the grid draws. */
  dayLabel: (date: IsoDate) => string;
  /** The phase of the semester a day lies in: the ground its cell stands on. */
  phaseOn: (date: IsoDate) => DayPhase | null;
  /** A week's name in the semester ("6. Woche"), in its Monday's corner where there is room. */
  weekName?: (monday: IsoDate) => string | null;
  width: number;
  /** The weeks share this height (an iPad's canvas); without it, a phone's cells. */
  height?: number;
}

/** A canvas' cells this wide hold titles; narrower ones, and a phone's at any width (they are lower), hold module codes. */
const TITLED = 84;
const CODES = 2;
const CODES_PAD = 3;
/** What the day's number and the paddings take of a titled cell's first line. */
const BESIDE = 38;

const headHeight = (fontScale: number) => Math.ceil(textLine("caps", fontScale)) + SPACE.s;
/** The day's number's own line, as tall as its text grows. */
const numberHeight = (fontScale: number) => Math.max(30, Math.ceil(textLine("denseTitle", fontScale)) + 6);
const phoneCell = (fontScale: number) =>
  numberHeight(fontScale) + CODES * (Math.ceil(textLine("mini", Math.min(fontScale, 1.4))) + 3) + 1;

/** A phone's month: as tall as its weeks. */
export function monthGridHeight(year: number, month: number, fontScale: number): number {
  return headHeight(fontScale) + monthWeeks(year, month).length * phoneCell(fontScale);
}

/**
 * A month that says what is due, not only that something is: a phone's cell names the module ("S100") in the shape of its kind,
 * an iPad's the date itself, as many as its height holds. A day of an exam period or without lectures stands on another ground,
 * so the shape of the semester shows without a legend.
 */
export function MonthGrid(props: MonthGridProps) {
  const { year, month, width, height } = props;
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const weeks = monthWeeks(year, month);
  const head = headHeight(fontScale);
  const weekHeight = height === undefined ? phoneCell(fontScale) : Math.floor((height - head) / weeks.length);
  const start = weeks[0] ?? props.today;
  const cell = width / 7;
  const read = useCodeReader(props.entries);
  const codeOf = (entry: MonthEntry) => read(entry, cell - 2 * CODES_PAD);
  return (
    <View>
      <View style={[styles.row, styles.head, { height: head }]}>
        {[0, 1, 2, 3, 4, 5, 6].map((i) => (
          <Txt key={i} variant="caps" tone={i > 4 ? "faint" : "muted"} center style={styles.cell}>
            {weekdayShort(addDays(start, i))}
          </Txt>
        ))}
      </View>
      {weeks.map((monday) => (
        <View key={monday} style={[styles.week, { height: weekHeight, borderTopColor: colors.border }]}>
          <Week {...props} monday={monday} cell={cell} weekHeight={weekHeight} codeOf={codeOf} />
        </View>
      ))}
    </View>
  );
}

function Week({
  year,
  month,
  monday,
  cell,
  weekHeight,
  today,
  selected,
  entries,
  onSelect,
  dayLabel,
  phaseOn,
  weekName,
  height,
  codeOf,
}: MonthGridProps & {
  monday: IsoDate;
  cell: number;
  weekHeight: number;
  /** What a narrow cell says of a date's code. */
  codeOf: (entry: MonthEntry) => string | null;
}) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const phaseInk = usePhaseInk();
  const titled = height !== undefined && cell >= TITLED;
  const number = numberHeight(fontScale);
  const days = [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(monday, i));
  const room = { width: cell - BESIDE, size: TYPE.small * textScale("small", fontScale) };
  const names = phaseNameDays(days, phaseOn, (text) => linesHold(text, room, 1));
  return (
    <>
      <View style={[StyleSheet.absoluteFill, styles.row]}>
        {days.map((day, i) => {
          const phase = phaseOn(day);
          const inMonth = Number(day.slice(5, 7)) === month && Number(day.slice(0, 4)) === year;
          const named = names.get(day);
          const own = titled ? [] : entries.filter((e) => e.first <= day && day <= e.last);
          const codes = own.filter((e) => e.kind !== "event");
          const optional = own.length > codes.length;
          return (
            <Pressable
              key={day}
              onPress={() => onSelect(day)}
              accessibilityRole="button"
              accessibilityState={{ selected: day === selected }}
              accessibilityLabel={dayLabel(day)}
              style={styles.cell}
            >
              {phase ? <PhaseGround phase={phase} /> : null}
              {day === selected ? (
                <View style={[styles.chosen, { borderColor: colors.accentText, backgroundColor: colors.todaySoft }]} />
              ) : null}
              <View style={[styles.number, { height: number }, titled ? styles.leading : styles.centred]}>
                <DayNumber
                  label={dayOfMonth(day).replace(".", "")}
                  today={day === today}
                  selected={day === selected}
                  quiet={!inMonth}
                />
                {titled && phase && named ? (
                  <Txt variant="small" numberOfLines={1} style={[styles.phase, { color: phaseInk(phase) }]}>
                    {named}
                  </Txt>
                ) : titled && i === 0 ? (
                  <Txt variant="small" tone="faint" numberOfLines={1} style={styles.weekName}>
                    {weekName?.(monday) ?? ""}
                  </Txt>
                ) : null}
                {/* Two codes fill the cell: what is on besides them shows beside the number. */}
                {optional && codes.length === CODES ? (
                  <View style={styles.corner}>
                    <KindDot kind="event" />
                  </View>
                ) : null}
              </View>
              {titled ? null : (
                <View style={[styles.codes, inMonth ? null : styles.outside]}>
                  {codes.slice(0, codes.length > CODES ? CODES - 1 : CODES).map((entry) => (
                    <CodeChip key={entry.id} entry={entry} code={codeOf(entry)} />
                  ))}
                  {codes.length > CODES ? (
                    <Txt variant="mini" tone="muted" center>
                      {`+${own.length - CODES + 1}`}
                    </Txt>
                  ) : null}
                  {codes.length < CODES && optional ? (
                    <View style={styles.dot}>
                      <KindDot kind="event" />
                    </View>
                  ) : null}
                </View>
              )}
            </Pressable>
          );
        })}
      </View>
      {titled ? (
        <View style={[styles.lanes, { top: number }]} pointerEvents="none">
          <LaneRows {...lanesIn(monday, entries, { cell, height: weekHeight - number - 2, fontScale })} cell={cell} />
        </View>
      ) : null}
    </>
  );
}

const CHOSEN_INSET = 1;

const styles = StyleSheet.create({
  row: { flexDirection: "row" },
  head: { alignItems: "center" },
  week: { borderTopWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  cell: { flex: 1, minWidth: 0 },
  chosen: {
    position: "absolute",
    top: CHOSEN_INSET,
    bottom: CHOSEN_INSET,
    left: CHOSEN_INSET,
    right: CHOSEN_INSET,
    borderWidth: 1.5,
    borderRadius: concentric(RADIUS.card, CHOSEN_INSET),
  },
  number: { paddingTop: 3, flexDirection: "row", alignItems: "center", gap: 2 },
  leading: { paddingHorizontal: 3 },
  centred: { justifyContent: "center" },
  phase: { flex: 1, minWidth: 0 },
  weekName: { flex: 1, minWidth: 0, textAlign: "right", paddingRight: 3 },
  lanes: { position: "absolute", left: 0, right: 0 },
  corner: { position: "absolute", right: 4, top: 6 },
  codes: { gap: 1, paddingHorizontal: CODES_PAD },
  outside: { opacity: 0.5 },
  dot: { alignItems: "center", paddingTop: 3 },
});
