import { addDays, type IsoDate } from "@studium-autopilot/core";
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import {
  DayNumber,
  dayOfMonth,
  elasticAxis,
  laneHeight,
  LaneRows,
  RADIUS,
  SPACE,
  textLine,
  textScale,
  time,
  Txt,
  useTheme,
  weekdayShort,
  weekLanes,
} from "../../ui";
import { drawnEnd, leastBlock } from "./blockHeight";
import { CrowdBox } from "./CrowdBox";
import { MIDNIGHT } from "./dayItems";
import { newDateOn } from "./openItem";
import { TimeBlock } from "./TimeBlock";
import type { Calendar } from "./useCalendar";
import { useItemColour } from "./useItemColour";
import { dueOn, WeekDue, weekDueHeight } from "./WeekDue";
import { columnPieces } from "./weekCrowds";
import { freeNames } from "./weekFree";

/** The hours' column and the days' heads at the default text size; both grow with their text. */
const GUTTER = 50;
const HEAD = 46;
const LEAST_HOUR = 40;
const MOST_HOUR = 78;
const GAP = 24;
const LANE_GAP = 2;
const LEAST_LANE = 46;
const MOST_ROWS = 3;

/**
 * An iPad's week: the days' heads, under each what is due that day, then all seven on one time axis that fills the canvas. Hours
 * no day uses fold together, so a talk on Monday evening doesn't push the week off the screen; a week still too full for a low
 * window scrolls under its heads. A free place starts a new date.
 */
export function WeekCanvas({
  monday,
  calendar,
  selected,
  onSelect,
  labelOf,
  width,
  height,
}: {
  monday: IsoDate;
  calendar: Calendar;
  selected: IsoDate;
  onSelect: (day: IsoDate) => void;
  labelOf: (day: IsoDate) => string;
  width: number;
  height: number;
}) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const colourOf = useItemColour();
  const { today, minute, entries, itemsOn, phases } = calendar;
  const days = [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(monday, i));
  const gutter = GUTTER * textScale("small", fontScale);
  const head = HEAD * textScale("area", fontScale);
  const cell = (width - gutter) / 7;
  // What has a clock time and takes a while stands on the axis; periods and what is due, under the days' heads.
  const all = weekLanes(
    monday,
    entries.filter((e) => e.last > e.first),
    MOST_ROWS,
  ).rows;
  const rows = all.slice(
    0,
    all.reduce((n, row, i) => (row.some((p) => p.kind !== "gap") ? i + 1 : n), 0),
  );
  const bars = rows.length ? rows.length * laneHeight(fontScale) + SPACE.xs : 0;
  const dues = days.map((day) => dueOn(calendar, day));
  const line = textLine("small", fontScale);
  const items = days.map((day) => itemsOn(day).timed);
  const free = freeNames(
    days.map((day) => phases.lectureFree(day)?.label ?? null),
    items.map((list) => list.length > 0),
  );
  const names = free.above.some(Boolean) ? line + SPACE.xs : 0;
  const due =
    names +
    bars +
    weekDueHeight(
      dues.map((dates) => dates.length),
      fontScale,
    );
  const axis = elasticAxis(items.flat(), {
    hour: LEAST_HOUR,
    most: MOST_HOUR,
    gap: GAP,
    fill: height - head - due - 2 * line,
  });
  const scrolls = axis !== null && axis.height + 2 * line > height - head - due;
  const nowDay = days.indexOf(today);
  const nowY = axis && nowDay >= 0 ? axis.y(minute) : null;
  const inside = nowY !== null && axis !== null && nowY > 0 && nowY < axis.height ? nowY : null;
  return (
    <View>
      <View style={[styles.row, { height: head, marginLeft: gutter }]}>
        {days.map((day, i) => (
          <Pressable
            key={day}
            onPress={() => onSelect(day)}
            accessibilityRole="button"
            accessibilityState={{ selected: day === selected }}
            accessibilityLabel={labelOf(day)}
            style={[styles.head, day === selected && day !== today ? { backgroundColor: colors.accentSoft } : null]}
          >
            <Txt variant="meta" tone={day === today ? "accentText" : i > 4 ? "faint" : "muted"} weight="semibold">
              {weekdayShort(day)}
            </Txt>
            <DayNumber label={dayOfMonth(day).replace(".", "")} today={day === today} quiet={i > 4} large />
          </Pressable>
        ))}
      </View>
      {due ? (
        <View style={{ height: due, marginLeft: gutter }}>
          {names ? (
            <View style={[styles.row, { height: names }]}>
              {days.map((day, i) => (
                <View key={day} style={styles.name}>
                  {free.above[i] ? (
                    <Txt variant="small" tone="muted" center fit>
                      {free.above[i]}
                    </Txt>
                  ) : null}
                </View>
              ))}
            </View>
          ) : null}
          {bars ? (
            <View style={{ height: bars }}>
              <LaneRows rows={rows} cell={cell} />
            </View>
          ) : null}
          <View style={styles.row}>
            {days.map((day, i) => (
              <WeekDue
                key={day}
                dates={dues[i] ?? []}
                day={day}
                calendar={calendar}
                width={cell}
                onMore={() => onSelect(day)}
              />
            ))}
          </View>
        </View>
      ) : null}
      <View
        style={{ height: height - head - due, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }}
      >
        <View style={[styles.grounds, { left: gutter }]}>
          {days.map((day, i) => (
            <View
              key={day}
              style={[
                styles.column,
                { borderLeftColor: colors.border, borderLeftWidth: StyleSheet.hairlineWidth },
                day === today ? { backgroundColor: colors.todaySoft } : i > 4 ? { backgroundColor: colors.bg } : null,
              ]}
            >
              {free.ground[i] ? (
                <Txt variant="small" tone="muted" center style={styles.free}>
                  {free.ground[i]}
                </Txt>
              ) : null}
            </View>
          ))}
        </View>
        {axis ? (
          <ScrollView
            scrollEnabled={scrolls}
            nestedScrollEnabled
            contentContainerStyle={{ paddingTop: line / 2, paddingBottom: line }}
          >
            <View style={{ height: axis.height }}>
              {axis.hours.map(({ minute: at, y }) => (
                <View key={at} style={[styles.hour, { top: y }]} pointerEvents="none">
                  <Txt
                    variant="small"
                    tone="faint"
                    tabular
                    style={{ width: gutter - 6, marginTop: -line / 2, paddingLeft: 6 }}
                  >
                    {inside !== null && Math.abs(inside - y) < line ? "" : time(at)}
                  </Txt>
                  <View style={[styles.rule, { backgroundColor: colors.border }]} />
                </View>
              ))}
              {axis.gaps.map((gap) => (
                <View
                  key={gap.from}
                  style={[
                    styles.fold,
                    { top: gap.top, height: gap.height, left: gutter, backgroundColor: colors.surface2 },
                  ]}
                  pointerEvents="none"
                />
              ))}
              {inside !== null ? (
                <View style={[styles.now, { top: inside }]} pointerEvents="none">
                  <View style={[styles.nowTime, { backgroundColor: colors.accentText, marginTop: -line / 2 }]}>
                    <Txt variant="label" tabular style={{ color: colors.bg }}>
                      {time(minute)}
                    </Txt>
                  </View>
                  <View style={[styles.nowRule, { backgroundColor: colors.accentText }]} />
                  <View
                    style={[
                      styles.nowDay,
                      { left: gutter + nowDay * cell, width: cell, backgroundColor: colors.accentText },
                    ]}
                  />
                </View>
              ) : null}
              {days.map((day, i) => (
                <View
                  key={day}
                  style={{ position: "absolute", left: gutter + i * cell, width: cell, height: axis.height }}
                >
                  <FreePlaces day={day} axis={axis} />
                  {columnPieces(items[i] ?? [], Math.max(1, Math.floor(cell / LEAST_LANE)), (item) =>
                    drawnEnd(item, axis.perMinute, fontScale),
                  ).map((piece) => {
                    const start = piece.kind === "one" ? piece.item.start : piece.start;
                    const end = piece.kind === "one" ? piece.item.end : piece.end;
                    const top = axis.y(start) + 1;
                    const box = { top, height: Math.max(leastBlock(fontScale), axis.y(end) - top - 1) };
                    const past = day < today ? false : day === today && end <= minute;
                    if (piece.kind === "many")
                      return <CrowdBox key={`many-${start}`} items={piece.items} {...box} width={cell - 4} />;
                    const each = (cell - 4 - LANE_GAP * (piece.lanes - 1)) / piece.lanes;
                    return (
                      <TimeBlock
                        key={piece.item.key}
                        item={piece.item}
                        colours={colourOf(piece.item)}
                        {...box}
                        left={2 + piece.lane * (each + LANE_GAP)}
                        width={each}
                        past={past}
                        {...(day === today && start < minute && minute < end && nowY !== null
                          ? { gone: nowY - top }
                          : {})}
                        timed={false}
                      />
                    );
                  })}
                </View>
              ))}
            </View>
          </ScrollView>
        ) : null}
      </View>
    </View>
  );
}

/** A column's free ground: a tap starts a date at that hour. A screen reader has the head's "Neuer Termin" instead. */
function FreePlaces({ day, axis }: { day: IsoDate; axis: NonNullable<ReturnType<typeof elasticAxis>> }) {
  return (
    <Pressable
      style={StyleSheet.absoluteFill}
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no"
      onLongPress={(e) => {
        const y = e.nativeEvent.locationY;
        const hour = [...axis.hours].reverse().find((one) => one.y <= y && one.minute < MIDNIGHT);
        newDateOn(day, hour?.minute);
      }}
    />
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row" },
  head: {
    borderRadius: RADIUS.control,
    margin: 4,
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: SPACE.s,
  },
  name: { flex: 1, paddingHorizontal: 4 },
  column: { flex: 1 },
  grounds: { position: "absolute", top: 0, right: 0, bottom: 0, flexDirection: "row" },
  // As wide as its day: 4 pt at either side broke "Weihnachtspau-se" on an 11" iPad.
  free: { marginTop: SPACE.xl, paddingHorizontal: 1 },
  hour: { position: "absolute", left: 0, right: 0, flexDirection: "row" },
  rule: { flex: 1, height: StyleSheet.hairlineWidth },
  fold: { position: "absolute", right: 0 },
  now: { position: "absolute", left: 4, right: 0, flexDirection: "row" },
  nowTime: { paddingHorizontal: 3, borderRadius: RADIUS.chip },
  nowRule: { flex: 1, height: 1, opacity: 0.35 },
  nowDay: { position: "absolute", height: 2, marginTop: -1, marginLeft: -4 },
});
