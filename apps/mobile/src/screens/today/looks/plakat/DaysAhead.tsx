import { StyleSheet, View } from "react-native";
import { atLuminance, ON_FIELD, RADIUS, shortDate, SPACE, textWidth, time, Txt, TYPE, useTheme } from "../../../../ui";
import type { Day } from "../dayTypes";
import { DoorPlate, Press } from "../parts";
import { Serif, serifFit } from "../Serif";
import { dayRows, monthRows, spokenCalendar, type DayCell, type Mark, type WeekCell } from "./calendar";
import { paleOn, paperOf, veilOn } from "./onField";
import { insteadOf } from "./programmeRows";
import { usePoster } from "./usePoster";

const WEEKDAYS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
/** The month beside its weeks. */
const MONTH = 38;
/** Every week is set at the size its widest neighbour needs. */
const WIDEST_SPAN = "24.–30.";

/**
 * A break as a calendar on the field: free days quiet, the marked ones on paper with their word in them, and after the break the
 * days of classes in their courses' colours again. Under it the class it goes on with, at its door.
 */
export function DaysAhead({ day, field }: { day: Day; field: string }) {
  const { large, short, serif } = usePoster();
  const { lead } = day;
  const rows = large ? null : dayRows(day, !short);
  const months = large || rows ? [] : monthRows(day);
  return (
    <>
      {rows ? (
        <View accessible accessibilityLabel={spokenCalendar(day, !short)} style={styles.rows}>
          <View style={styles.row}>
            {WEEKDAYS.map((name) => (
              <Txt key={name} variant="small" center style={[styles.grow, { color: paleOn(field) }]}>
                {name}
              </Txt>
            ))}
          </View>
          {rows.map((cells, row) => (
            <View key={row} style={styles.row}>
              {cells.map((cell, i) =>
                cell ? <DayBox key={i} cell={cell} field={field} /> : <View key={i} style={styles.grow} />,
              )}
            </View>
          ))}
        </View>
      ) : null}
      {months.length ? (
        <View accessible accessibilityLabel={spokenCalendar(day, !short)} style={styles.rows}>
          {months.map(({ month, weeks }) => (
            <View key={weeks[0]?.monday} style={styles.row}>
              <View style={{ width: MONTH * serif - SPACE.xs }}>
                <Serif size={17} colour={ON_FIELD.ink}>
                  {month}
                </Serif>
              </View>
              {weeks.map((week) => (
                <WeekBox key={week.monday} week={week} field={field} />
              ))}
              {Array.from({ length: 5 - weeks.length }, (_, i) => (
                <View key={i} style={styles.grow} />
              ))}
            </View>
          ))}
        </View>
      ) : null}
      {lead ? (
        <Press onPress={lead.open} label={lead.spoken} style={[styles.next, large ? styles.stacked : null]}>
          <View style={large ? null : styles.grow}>
            <Txt variant="denseTitle" tabular style={{ color: paleOn(field) }}>
              {lead.timed ? `${shortDate(day.date, day.today)} um ${time(lead.start)}` : shortDate(day.date, day.today)}
            </Txt>
            <Serif size={short ? 22 : 25} colour={ON_FIELD.ink} leading={1.16} wraps>
              {lead.name}
            </Serif>
            <NextNotes day={day} field={field} />
          </View>
          {lead.door ? (
            <DoorPlate
              door={lead.door}
              ink={field}
              fill={ON_FIELD.paper}
              line={ON_FIELD.paper}
              number={short ? 22 : 26}
            />
          ) : null}
        </Press>
      ) : null}
    </>
  );
}

function NextNotes({ day, field }: { day: Day; field: string }) {
  const { lead } = day;
  if (!lead) return null;
  const changed = [lead.state, lead.was, insteadOf(lead)].filter((word) => word !== null);
  const notes = [lead.unsure ? "je nach Gruppe" : lead.group, lead.door ? null : lead.place, lead.chat].filter(
    (word) => word !== null,
  );
  return (
    <>
      {changed.length ? (
        <Txt variant="denseTitle" style={{ color: ON_FIELD.amber }}>
          {changed.join(", ")}
        </Txt>
      ) : null}
      {notes.length ? (
        <Txt variant="meta" style={{ color: paleOn(field) }}>
          {notes.join(", ")}
        </Txt>
      ) : null}
    </>
  );
}

/** A marked day's paper and the ink on it; null for a day that only has its number. */
function usePaper(field: string) {
  const { colors } = useTheme();
  return (mark: Mark): { fill: string; ink: string } | null =>
    mark === "exam"
      ? { fill: paperOf(colors.bad), ink: ON_FIELD.print }
      : mark === "deadline"
        ? { fill: ON_FIELD.amber, ink: ON_FIELD.print }
        : mark === "back"
          ? { fill: ON_FIELD.paper, ink: field }
          : null;
}

function DayBox({ cell, field }: { cell: DayCell; field: string }) {
  const { width, small, serif, short } = usePoster();
  const paper = usePaper(field)(cell.mark);
  const room = (width - 6 * SPACE.xs) / 7 - 2;
  const word = cell.words.find((form) => textWidth(form, "semibold", TYPE.caps * small) <= room);
  const lessons = !cell.free && !cell.weekend && cell.classes.length > 0;
  const ink = paper?.ink ?? (cell.weekend && !cell.mark ? paleOn(field) : ON_FIELD.ink);
  return (
    <View
      style={[
        styles.day,
        { height: (short ? 36 : 42) * (small > 1.2 ? 1.2 : 1) },
        paper ? { backgroundColor: paper.fill } : cell.weekend ? null : { backgroundColor: veilOn(field) },
        cell.mark === "today" ? { borderColor: ON_FIELD.ink } : null,
      ]}
    >
      <Serif size={serifFit("30", word ? 17 : 19, room, serif)} colour={ink} leading={1.1}>
        {String(Number(cell.date.slice(8)))}
      </Serif>
      {word ? (
        <Txt
          variant="small"
          weight="medium"
          numberOfLines={1}
          hyphens={false}
          style={[styles.word, { color: cell.mark === "due" ? ON_FIELD.amber : ink }]}
        >
          {word}
        </Txt>
      ) : lessons ? (
        <View style={styles.stripes}>
          {cell.classes.slice(0, 4).map((colour, i) => (
            <View key={i} style={[styles.stripe, { backgroundColor: atLuminance(colour, 0.5) }]} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

function WeekBox({ week, field }: { week: WeekCell; field: string }) {
  const { width, small, serif, short } = usePoster();
  const paper = usePaper(field)(week.mark);
  const room = (width - MONTH * serif - 5 * SPACE.xs) / 5 - 4;
  const word = week.words.find((form) => textWidth(form, "semibold", TYPE.caps * small) <= room);
  return (
    <View
      style={[
        styles.day,
        { height: short ? 36 : 42, backgroundColor: paper?.fill ?? veilOn(field) },
        week.mark === "today" ? { borderColor: ON_FIELD.ink } : null,
      ]}
    >
      <Serif size={serifFit(WIDEST_SPAN, 15, room, serif)} colour={paper?.ink ?? ON_FIELD.ink} leading={1.15}>
        {week.span}
      </Serif>
      {word ? (
        <Txt
          variant="small"
          weight="semibold"
          numberOfLines={1}
          style={[styles.word, { color: paper?.ink ?? ON_FIELD.ink }]}
        >
          {word}
        </Txt>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  rows: { gap: SPACE.xs },
  row: { flexDirection: "row", gap: SPACE.xs, alignItems: "center" },
  grow: { flex: 1, minWidth: 0 },
  day: {
    flex: 1,
    minWidth: 0,
    borderRadius: RADIUS.day,
    borderWidth: 1.5,
    borderColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
  },
  // A point smaller than the app's small text: "Prüfung" in a seventh of the line.
  word: { fontSize: TYPE.caps, lineHeight: 13 },
  stripes: { flexDirection: "row", gap: 2, height: 4, marginTop: 5, marginBottom: 3 },
  stripe: { width: 7, height: 4, borderRadius: RADIUS.mark },
  next: { flexDirection: "row", alignItems: "center", gap: SPACE.m },
  stacked: { flexDirection: "column", alignItems: "flex-start" },
});
