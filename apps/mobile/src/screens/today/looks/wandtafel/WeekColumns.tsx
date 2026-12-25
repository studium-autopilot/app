import type { IsoDate } from "@studium-autopilot/core";
import { Animated, StyleSheet, View } from "react-native";
import { dayOfMonth, RADIUS, Txt, weekdayLong, weekdayShort } from "../../../../ui";
import { Press } from "../parts";
import { Serif } from "../Serif";
import { LINE, type Entry, type Line, type WeekDay } from "./cells";
import { spokenDay } from "./spoken";
import type { Slate } from "./slate";
import { ENTRY_GAP, ENTRY_PAD, entryHeight, FOLD_PAD, OPEN_PAD, ROW_PAD, type WeekLayout } from "./weekLayout";

const HEAD = 28;

export interface WeekProps {
  days: readonly WeekDay[];
  today: IsoDate;
  /** The keys of what the top of the board speaks of. */
  lit: ReadonlySet<string | undefined>;
  slate: Slate;
  scale: number;
  onOpen: (date: IsoDate) => void;
}

/** Five days side by side on the board's ruled lines: the open one wide, its classes with time and room, the others by name. */
export function WeekColumns({
  layout,
  before,
  way,
  today,
  lit,
  slate,
  scale,
  onOpen,
}: WeekProps & { layout: WeekLayout; before: WeekLayout; way: Animated.Value }) {
  const between = (from: number, to: number) => way.interpolate({ inputRange: [0, 1], outputRange: [from, to] });
  const row = (i: number) => ({ height: between(before.heights[i] ?? 0, layout.heights[i] ?? 0) });
  const head = { height: HEAD * scale };
  return (
    <View style={styles.week}>
      {layout.gutter ? (
        <View style={{ width: layout.gutter }} aria-hidden>
          <View style={head} />
          {layout.rows.map((hours, i) => (
            <Animated.View key={hours} style={[styles.row, { borderColor: slate.line }, row(i)]}>
              <Txt variant="small" tabular style={[styles.hour, { color: slate.soft }]}>
                {String(hours * 2)}
              </Txt>
            </Animated.View>
          ))}
        </View>
      ) : null}
      {layout.columns.map(({ day, open, width, cells }, i) => {
        const moved = open !== before.columns[i]?.open;
        const content = (
          <Animated.View style={{ width, opacity: moved ? way : 1 }}>
            <DayHead date={day.date} open={open} today={day.date === today} slate={slate} style={head} />
            {cells.map((cell, n) => (
              <Animated.View
                key={layout.rows[n]}
                style={[
                  styles.row,
                  {
                    borderColor: slate.line,
                    paddingLeft: open ? OPEN_PAD - ENTRY_IN : FOLD_PAD,
                    paddingRight: open ? OPEN_PAD - ENTRY_IN : 0,
                  },
                  row(n),
                ]}
              >
                {cell.map((entry) => (
                  <Written
                    key={entry.key}
                    entry={entry}
                    open={open}
                    lit={lit.has(entry.key)}
                    slate={slate}
                    scale={scale}
                  />
                ))}
              </Animated.View>
            ))}
          </Animated.View>
        );
        const outer = [styles.column, { width: between(before.columns[i]?.width ?? width, width) }];
        return (
          <Animated.View key={day.date} style={outer}>
            {open ? (
              <View style={[styles.open, { backgroundColor: slate.open }]}>{content}</View>
            ) : (
              <Press onPress={() => onOpen(day.date)} label={spokenDay(day)} expanded={false}>
                {content}
              </Press>
            )}
          </Animated.View>
        );
      })}
    </View>
  );
}

/** How much of the open column's padding lies inside an entry, on the lead's fill. */
const ENTRY_IN = 5;

function DayHead({
  date,
  open,
  today,
  slate,
  style,
}: {
  date: IsoDate;
  open: boolean;
  today: boolean;
  slate: Slate;
  style: { height: number };
}) {
  const number = `${dayOfMonth(date)}.`;
  if (open)
    return (
      <View accessible accessibilityRole="header" style={[styles.head, { paddingHorizontal: OPEN_PAD }, style]}>
        <Serif size={16} colour={slate.ink} leading={1.3} wraps>
          {`${today ? "Heute" : weekdayLong(date)} ${number}`}
        </Serif>
      </View>
    );
  return (
    <View style={[styles.head, { paddingLeft: FOLD_PAD }, style]}>
      <Txt variant="small" weight={today ? "semibold" : "regular"} style={{ color: today ? slate.ink : slate.soft }}>
        {`${weekdayShort(date)} ${number}`}
      </Txt>
    </View>
  );
}

function Written({
  entry,
  open,
  lit,
  slate,
  scale,
}: {
  entry: Entry;
  open: boolean;
  lit: boolean;
  slate: Slate;
  scale: number;
}) {
  const { block } = entry;
  // The class at the top of the board is the one filled field: chalk laid flat, dark words on it.
  const filled = lit && block !== null;
  const lines = entry.lines.map((line, i) => (
    <Txt
      key={i}
      variant="small"
      weight={line.kind === "meta" ? "regular" : "semibold"}
      fit
      strike={line.strike === true}
      tabular={line.kind === "meta"}
      style={{
        fontSize: LINE[line.kind].size,
        lineHeight: LINE[line.kind].height,
        color: filled ? slate.print : colourOf(line, block?.colour, slate),
      }}
    >
      {line.text}
    </Txt>
  ));
  const fill = filled ? { backgroundColor: slate.chalk(block.colour) } : null;
  if (!open || !block)
    return (
      <View style={[styles.folded, open ? styles.entry : null, fill && !open ? [styles.lit, fill] : null]}>
        {lines}
      </View>
    );
  const height = entryHeight(entry, true) * scale;
  const over = Math.max(0, (44 - height) / 2);
  return (
    <Press onPress={block.open} label={block.spoken} reach={{ top: over, bottom: over }} style={[styles.entry, fill]}>
      {lines}
    </Press>
  );
}

function colourOf(line: Line, module: string | undefined, slate: Slate): string {
  if (line.tone === "amber") return slate.amber;
  return line.tone === "name" && module ? slate.chalk(module) : slate.soft;
}

const styles = StyleSheet.create({
  week: { flexDirection: "row" },
  column: { overflow: "hidden" },
  open: { borderRadius: RADIUS.chip, overflow: "hidden" },
  row: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: ROW_PAD, overflow: "hidden" },
  hour: { fontSize: 11, lineHeight: 13 },
  head: { justifyContent: "center" },
  folded: { marginBottom: ENTRY_GAP },
  entry: {
    paddingHorizontal: ENTRY_IN,
    paddingVertical: ENTRY_PAD,
    marginBottom: ENTRY_GAP,
    borderRadius: RADIUS.chip,
  },
  lit: { borderRadius: RADIUS.mark, marginLeft: -FOLD_PAD, paddingLeft: FOLD_PAD },
});
