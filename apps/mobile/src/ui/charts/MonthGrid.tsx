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
import { phaseNames, type DayPhase } from "./monthPhases";
import { PhaseGround, usePhaseInk } from "./PhaseGround";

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

/** Cells this wide hold titles; narrower ones, a phone's, hold module codes. */
const TITLED = 84;
const NUMBER = 30;
const CODES = 2;
/** What the day's number and the paddings take of a titled cell's first line. */
const BESIDE = 38;

const headHeight = (fontScale: number) => Math.ceil(textLine("caps", fontScale)) + SPACE.s;
const phoneCell = (fontScale: number) =>
  NUMBER + CODES * (Math.ceil(textLine("mini", Math.min(fontScale, 1.4))) + 3) + 1;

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
          <Week {...props} monday={monday} cell={width / 7} weekHeight={weekHeight} />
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
}: MonthGridProps & { monday: IsoDate; cell: number; weekHeight: number }) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const phaseInk = usePhaseInk();
  const titled = cell >= TITLED;
  const days = [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(monday, i));
  const room = { width: cell - BESIDE, size: TYPE.small * textScale("small", fontScale) };
  const fits = (text: string) => linesHold(text, room, 1);
  return (
    <>
      <View style={[StyleSheet.absoluteFill, styles.row]}>
        {days.map((day, i) => {
          const phase = phaseOn(day);
          const inMonth = Number(day.slice(5, 7)) === month && Number(day.slice(0, 4)) === year;
          const begins = (at: number) =>
            at >= 0 && phase && phaseOn(days[at] ?? day)?.label === phase.label
              ? at === 0 || phaseOn(addDays(monday, at - 1))?.label !== phase.label
              : false;
          const names = phase ? phaseNames(phase, fits) : null;
          const named = begins(i) ? names?.[0] : begins(i - 1) ? names?.[1] : null;
          const own = titled ? [] : entries.filter((e) => e.first <= day && day <= e.last);
          const codes = own.filter((e) => e.kind !== "event");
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
              <View style={[styles.number, titled ? styles.leading : styles.centred]}>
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
              </View>
              {titled ? null : (
                <View style={[styles.codes, inMonth ? null : styles.outside]}>
                  {codes.slice(0, codes.length > CODES ? CODES - 1 : CODES).map((entry) => (
                    <CodeChip key={entry.id} entry={entry} />
                  ))}
                  {codes.length > CODES ? (
                    <Txt variant="mini" tone="muted" center>
                      {`+${codes.length - CODES + 1}`}
                    </Txt>
                  ) : null}
                  {codes.length < CODES && own.length > codes.length ? (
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
        <View style={styles.lanes} pointerEvents="none">
          <LaneRows
            rows={lanesIn(monday, entries, { cell, height: weekHeight - NUMBER - 2, fontScale })}
            cell={cell}
            lines={2}
          />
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
  number: { height: NUMBER, paddingTop: 3, flexDirection: "row", alignItems: "center", gap: 2 },
  leading: { paddingHorizontal: 3 },
  centred: { justifyContent: "center" },
  phase: { flex: 1, minWidth: 0 },
  weekName: { flex: 1, minWidth: 0, textAlign: "right", paddingRight: 3 },
  lanes: { position: "absolute", top: NUMBER, left: 0, right: 0 },
  codes: { gap: 1, paddingHorizontal: 3 },
  outside: { opacity: 0.5 },
  dot: { alignItems: "center", paddingTop: 3 },
});
