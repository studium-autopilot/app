import { StyleSheet, useWindowDimensions, View } from "react-native";
import { RADIUS, SPACE, textScale, Txt } from "../../../../ui";
import type { Day } from "../dayTypes";
import { Press } from "../parts";
import { Serif } from "../Serif";
import { dayRows, placeLabels, weekRows, type CalendarCell, type CalendarLabel, type CalendarRow } from "./calendar";
import type { Slate } from "./slate";

const WEEKDAYS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
/** The most Mondays a month has. */
const WEEKS = 5;
const NUMERAL = 21;

/** The days (or weeks) until it goes on, with what they hold written under them. */
export function BoardCalendar({ day, slate, width }: { day: Day; slate: Slate; width: number }) {
  const scale = textScale("small", useWindowDimensions().fontScale);
  const byWeek = day.weeks.length > 0;
  const rows = byWeek ? weekRows(day) : dayRows(day);
  const cell = width / (byWeek ? WEEKS : WEEKDAYS.length);
  return (
    <View>
      <View style={styles.row} aria-hidden>
        {byWeek ? (
          <Txt variant="small" style={{ color: slate.soft }}>
            Wochen nach ihrem Montag
          </Txt>
        ) : (
          WEEKDAYS.map((name) => (
            <Txt key={name} variant="small" center style={{ width: cell, color: slate.soft }}>
              {name}
            </Txt>
          ))
        )}
      </View>
      {rows.map((row) => (
        <View key={row.key} style={[styles.week, { borderColor: slate.line }]}>
          {row.head ? (
            <Serif size={16} colour={slate.soft}>
              {row.head}
            </Serif>
          ) : null}
          <View style={styles.row} aria-hidden>
            {row.cells.map((item) => (
              <Cell key={item.key} cell={item} width={cell} slate={slate} lead={day.lead?.colour ?? null} />
            ))}
          </View>
          <Labels row={row} cell={cell} width={width} scale={scale} slate={slate} />
        </View>
      ))}
    </View>
  );
}

function Cell({ cell, width, slate, lead }: { cell: CalendarCell; width: number; slate: Slate; lead: string | null }) {
  const ink = cell.back ? slate.print : cell.past ? slate.soft : slate.ink;
  return (
    <View style={[styles.cell, { width }]}>
      <View
        style={[
          styles.day,
          {
            borderColor: cell.today ? slate.ink : "transparent",
            backgroundColor: cell.back && lead ? slate.chalk(lead) : "transparent",
          },
        ]}
      >
        <Serif size={cell.past ? NUMERAL - 4 : NUMERAL} colour={ink} leading={1.2} center>
          {cell.text}
        </Serif>
        {cell.month ? (
          <Txt variant="small" style={{ color: ink }}>
            {cell.month}
          </Txt>
        ) : null}
      </View>
      <View style={styles.strokes}>
        {cell.classes.slice(0, 5).map((colour, i) => (
          <View key={i} style={[styles.stroke, { backgroundColor: slate.chalk(colour) }]} />
        ))}
      </View>
    </View>
  );
}

function Labels({
  row,
  cell,
  width,
  scale,
  slate,
}: {
  row: CalendarRow;
  cell: number;
  width: number;
  scale: number;
  slate: Slate;
}) {
  if (!row.labels.length) return null;
  const colour = (label: CalendarLabel) =>
    ({ ink: slate.ink, soft: slate.soft, amber: slate.amber, exam: slate.exam })[label.tone];
  const spoken = (label: CalendarLabel) => `${label.day} ${label.text}`;
  const placed = placeLabels(row.labels, cell, width, scale);
  if (!placed)
    return (
      <View style={styles.list}>
        {row.labels.map((label) => (
          <Press
            key={label.key}
            onPress={label.open}
            label={spoken(label)}
            reach={{ top: 8, bottom: 8 }}
            style={styles.listed}
          >
            <Txt variant="small" weight="semibold" style={[styles.on, { color: slate.soft }]}>
              {label.day}
            </Txt>
            <Txt variant="small" weight="semibold" style={[styles.grow, { color: colour(label) }]}>
              {label.text}
            </Txt>
          </Press>
        ))}
      </View>
    );
  const lines = Math.max(...placed.map((label) => label.lines.length));
  return (
    <View style={{ height: Math.ceil(lines * 13 * scale) }}>
      {placed.map((label) => (
        <Press
          key={label.key}
          onPress={label.open}
          label={spoken(label)}
          reach={{ top: 34, bottom: 4, left: 8, right: 8 }}
          style={[styles.label, { left: label.left, width: label.width }]}
        >
          {label.lines.map((line, i) => (
            <Txt
              key={i}
              variant="small"
              weight="semibold"
              fit
              center
              style={[styles.written, { color: colour(label) }]}
            >
              {line}
            </Txt>
          ))}
        </Press>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row" },
  week: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 3, paddingBottom: 5 },
  cell: { alignItems: "center" },
  day: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 2,
    minWidth: 28,
    justifyContent: "center",
    paddingHorizontal: 5,
    borderWidth: 1.5,
    borderRadius: RADIUS.pill,
  },
  strokes: { flexDirection: "row", gap: 2, height: 8, alignItems: "center" },
  stroke: { width: 7, height: 3, borderRadius: RADIUS.hair },
  label: { position: "absolute", top: 0 },
  written: { fontSize: 11, lineHeight: 13 },
  list: { gap: SPACE.xs, paddingTop: 2 },
  listed: { flexDirection: "row", gap: SPACE.s, minHeight: 28 },
  on: { minWidth: 48 },
  grow: { flex: 1, minWidth: 0 },
});
