import type { Exam } from "@studium-autopilot/core";
import { useState } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View, type ViewStyle } from "react-native";
import { examColours, pinPlaces, type PeriodStrip, type StripDay, type StripPin } from "./examSeason";
import { dayOfMonth } from "../text/format";
import { Swatch } from "../primitives/ModuleTag";
import { numbersInCells, stripLine, type LineLabel } from "./stripLine";
import { Txt, type TextTone } from "../primitives/Text";
import { RADIUS, SPACE } from "../tokens/theme";
import { useTheme } from "../tokens/useTheme";

const CELL = 26;
/** A cell without its number: a tile as the semester strip's. */
const BARE_CELL = 16;
const CELL_GAP = 2;
/** A pin: the module line and one line under it; on a phone the module line alone (the rows under the strip have the day). */
const PIN = { full: { width: 74, height: 36 }, compact: { width: 54, height: 20 } } as const;
const PIN_GAP = 4;
const STEM = 6;
const MAX_SCALE = 1.6;
/** The line under the strip, at the default text size. */
const LINE = 16;
/** A centred number's box reaches this far past its estimated width on either side. */
const LINE_PAD = 6;
const LINE_TONE: Readonly<Record<LineLabel["kind"], TextTone>> = {
  today: "accentText",
  month: "muted",
  mark: "text",
  day: "muted",
};

export interface PinText {
  /** "S100" */
  code: string;
  /** "Mo 08.02.", "in 12 Tagen", "bestanden" */
  line: string;
  tone: "text" | "muted" | "good";
  /** Read out for VoiceOver. */
  label: string;
}

/**
 * An exam period day by day (the plugin's day strip): one cell per day with its number, an exam's day solid in the exam colour
 * (written: faint), an interim test's ringed in the teaching colour, the other sitting of a module with a dashed exam edge,
 * every other day alike (weekends had a lighter shade nothing named: review O1), today's number in the accent over a bar; where
 * the cells are too narrow for two digits with room, they carry no numbers and the line under the strip names today, the exams'
 * days and the Mondays (`stripLine`; a phone's three weeks read as one string of digits, review o4). Above
 * it a pin per exam (module colour and code, and on wide screens a second line the caller writes, the weekday with the day),
 * stacked in rows so no two overlap at any width. The pins and the labels under the strip need its width: a caller that knows it
 * from its layout passes `estimate`, so they stand in the first frame (Heute's dark exam season showed neither, review o3: the
 * measured width never came) and the measure moves them by a point at most.
 */
export function ExamDayStrip({
  strip,
  colourOf,
  text,
  onPress,
  compact = false,
  months = false,
  estimate,
}: {
  strip: PeriodStrip;
  colourOf: (code: string | undefined) => string;
  text: (pin: StripPin) => PinText;
  onPress: (exam: Exam) => void;
  /** One-line pins (a phone). */
  compact?: boolean;
  /**
   * On the line under the strip, "heute" under today's cell, whose bar said nothing on its own (review o2), and a month's short
   * name from its first day, today's own month not (Heute's strip runs across months: "28 1"). Without numbers in the cells the
   * line names today in any case.
   */
  months?: boolean;
  /** The strip's width before it is measured (`weekGridWidth` on Heute). */
  estimate?: number;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const c = examColours(theme);
  const scale = Math.min(useWindowDimensions().fontScale, MAX_SCALE);
  const [measured, setMeasured] = useState(0);
  const width = measured || estimate || 0;
  const size = compact ? PIN.compact : PIN.full;
  const pinWidth = size.width * scale;
  const pinHeight = size.height * scale;
  const place = pinPlaces(
    strip.days.length,
    strip.pins.map((pin) => pin.index),
    width,
    { width: pinWidth, height: pinHeight },
    { cell: CELL_GAP, pin: PIN_GAP },
  );
  const { centre, rows: rowCount } = place;
  const pinsHeight = rowCount ? rowCount * pinHeight + STEM : 0;
  const topOf = (i: number) => place.tops[i] ?? 0;
  // Until the strip is measured (Prüfungen passes no estimate) its cells stand as tall as with numbers, which most strips keep.
  const inCells = width ? numbersInCells(place.cell, scale) : true;
  const labels = stripLine({ days: strip.days, cell: place.cell, gap: CELL_GAP, width, scale, months, inCells });

  const fill = (day: StripDay): ViewStyle => {
    if (day.mark === "exam") return { backgroundColor: day.past ? c.other : c.exam };
    if (day.mark === "interim") return { backgroundColor: c.interimFill, borderWidth: 2, borderColor: c.interim };
    if (day.mark === "other")
      return { backgroundColor: colors.card, borderWidth: 1, borderStyle: "dashed", borderColor: c.exam };
    return { backgroundColor: colors.surface2 };
  };

  return (
    <View onLayout={(e) => setMeasured(e.nativeEvent.layout.width)}>
      {rowCount ? (
        <View style={{ height: pinsHeight }}>
          {/* Stems first, in one layer: a pin of a higher row draws its stem behind the pins below, never through their text. */}
          {strip.pins.map((pin, i) => (
            <View
              key={`stem-${pin.exam.event.id}-${pin.state}`}
              style={[
                styles.stem,
                {
                  left: centre(pin.index) - 0.5,
                  top: topOf(i) + pinHeight - 2,
                  height: pinsHeight - topOf(i) - pinHeight + 2,
                  backgroundColor: pin.state === "other" ? colors.border : colors.borderStrong,
                },
              ]}
            />
          ))}
          {strip.pins.map((pin, i) => {
            const t = text(pin);
            return (
              <Pressable
                key={`${pin.exam.event.id}-${pin.state}`}
                onPress={() => onPress(pin.exam)}
                hitSlop={compact ? { top: 12, bottom: 12, left: 4, right: 4 } : 6}
                accessibilityRole="button"
                accessibilityLabel={t.label}
                style={({ pressed }) => [
                  styles.pin,
                  {
                    left: place.lefts[i] ?? 0,
                    top: topOf(i),
                    width: pinWidth,
                    height: pinHeight - 2,
                    backgroundColor: pressed ? colors.surface2 : colors.card,
                  },
                ]}
              >
                <View style={styles.code}>
                  <Swatch color={colourOf(pin.exam.moduleCode)} size={10} />
                  <Txt variant="label" tone={pin.state === "other" ? "muted" : "text"} tabular fit={0.75}>
                    {t.code}
                  </Txt>
                </View>
                {compact ? null : (
                  <Txt variant="small" tone={t.tone} tabular fit={0.75} center>
                    {t.line}
                  </Txt>
                )}
              </Pressable>
            );
          })}
        </View>
      ) : null}
      <View style={[styles.days, { height: inCells ? CELL : BARE_CELL }]}>
        {strip.days.map((day) => (
          <View key={day.date} style={[styles.day, fill(day)]}>
            {inCells ? (
              <Txt
                variant={day.mark || day.today ? "label" : "small"}
                tone={day.today ? "accentText" : day.past && !day.mark ? "faint" : day.mark ? "text" : "muted"}
                tabular
                fit={0.5}
                style={day.mark === "exam" && !day.past ? { color: c.onExam } : null}
              >
                {dayOfMonth(day.date).replace(".", "")}
              </Txt>
            ) : null}
            {day.today ? <View style={[styles.todayBar, { backgroundColor: colors.accentText }]} /> : null}
          </View>
        ))}
      </View>
      {labels.length ? (
        <View style={[styles.line, { height: Math.ceil(LINE * scale) }]}>
          {labels.map((label) => (
            // A day's number stands in a box wider than its estimate, centred, so it sits under its cell whatever iOS draws.
            <Txt
              key={`${label.kind}-${label.text}-${Math.round(label.left)}`}
              variant={label.kind === "mark" ? "label" : "small"}
              tone={LINE_TONE[label.kind]}
              tabular
              numberOfLines={1}
              center={label.align === "center"}
              style={[
                styles.label,
                label.align === "center"
                  ? { left: label.left - LINE_PAD, width: label.width + 2 * LINE_PAD }
                  : { left: label.left },
              ]}
            >
              {label.text}
            </Txt>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stem: { position: "absolute", width: 1 },
  pin: { position: "absolute", alignItems: "center", justifyContent: "center", gap: 1, borderRadius: RADIUS.day },
  code: { flexDirection: "row", alignItems: "center", gap: 4 },
  days: { flexDirection: "row", gap: CELL_GAP, marginTop: SPACE.xs },
  day: { flex: 1, borderRadius: RADIUS.chip, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  todayBar: { position: "absolute", left: 3, right: 3, bottom: 2, height: 2, borderRadius: RADIUS.pill },
  line: { marginTop: 2 },
  label: { position: "absolute", top: 0 },
});
