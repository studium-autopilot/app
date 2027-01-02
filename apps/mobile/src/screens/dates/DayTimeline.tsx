import { layoutLanes, type IsoDate } from "@studium-autopilot/core";
import { useState } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { elasticAxis, minutes, RADIUS, SPACE, textLine, textScale, time, Txt, useTheme } from "../../ui";
import { drawnEnd, leastBlock } from "./blockHeight";
import { DAY_HOURS, type TimedItem } from "./dayItems";
import { newDateOn } from "./openItem";
import { TimeBlock } from "./TimeBlock";
import { useItemColour } from "./useItemColour";

const HOUR = 52;
const GAP = 32;
const GUTTER = 40;
const LANE_GAP = 3;
/** Room above the first hour's line for its number, and below the last. */
const EDGE = 8;

/**
 * A day on its time axis (`elasticAxis`), from morning to evening: each thing as long as it lasts, two at once side by side, a longer free stretch folded
 * into a line that says how long it is and starts a new date there on a tap. Today, a line marks now and what is over steps back.
 */
export function DayTimeline({
  day,
  items,
  today,
  minute,
}: {
  day: IsoDate;
  items: readonly TimedItem[];
  today: IsoDate;
  /** Now, minutes after midnight. */
  minute: number;
}) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const colourOf = useItemColour();
  const [width, setWidth] = useState(0);
  const grow = Math.min(fontScale, 1.6);
  if (!items.length) return null;
  const axis = elasticAxis(items, { day: DAY_HOURS, hour: HOUR * grow, gap: GAP * grow });
  const lanes = layoutLanes(
    items.map((i) => ({ day, start: i.start, end: drawnEnd(i, axis.perMinute, fontScale), placeholder: false })),
  );
  const gutter = Math.ceil(GUTTER * textScale("small", fontScale));
  const column = Math.max(0, width - gutter);
  const isToday = day === today;
  const showNow = isToday && axis.shows(minute);
  const nowY = axis.y(minute);
  const line = textLine("small", fontScale);
  return (
    <View style={{ height: axis.height + 2 * EDGE }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <View style={styles.body}>
        {axis.hours.map(({ minute: at, y }) => (
          <View key={at} style={[styles.hour, { top: y }]} pointerEvents="none">
            {/* Now's own time stands in the gutter: an hour under it would read as one number over another. */}
            <View style={{ width: gutter, marginTop: -line / 2 }}>
              {showNow && Math.abs(nowY - y) < line ? null : (
                <Txt variant="small" tone="faint" tabular>
                  {time(at)}
                </Txt>
              )}
            </View>
            <View style={[styles.rule, { backgroundColor: colors.border }]} />
          </View>
        ))}
        {/* Under the blocks: inside the one that runs, its own shade says how far it is. */}
        {showNow ? (
          <View style={[styles.now, { top: nowY }]} pointerEvents="none">
            <View style={[styles.nowTime, { backgroundColor: colors.accentText, marginTop: -line / 2 }]}>
              <Txt variant="label" tabular style={{ color: colors.bg }}>
                {time(minute)}
              </Txt>
            </View>
            <View style={[styles.nowLine, { backgroundColor: colors.accentText }]} />
          </View>
        ) : null}
        {axis.gaps.map((gap) => (
          <Pressable
            key={gap.from}
            onPress={() => newDateOn(day, gap.from)}
            accessibilityRole="button"
            accessibilityLabel={`${minutes(gap.to - gap.from)} frei ab ${time(gap.from)}, neuer Termin`}
            style={[styles.gap, { top: gap.top, height: gap.height, left: gutter }]}
          >
            {/* On the page's ground, over the line for now, which struck it through. */}
            <Txt variant="small" tone="faint" style={[styles.free, { backgroundColor: colors.bg }]}>
              {`${minutes(gap.to - gap.from)} frei`}
            </Txt>
          </Pressable>
        ))}
        {column > 0
          ? items.map((item, i) => {
              const { lane = 0, lanes: of = 1 } = lanes[i] ?? {};
              const top = axis.y(item.start);
              const each = (column - LANE_GAP * (of - 1)) / of;
              return (
                <TimeBlock
                  key={item.key}
                  item={item}
                  colours={colourOf(item)}
                  top={top + 1}
                  left={gutter + lane * (each + LANE_GAP)}
                  width={each}
                  height={Math.max(leastBlock(fontScale), axis.y(item.end) - top - 2)}
                  past={isToday && item.end <= minute}
                  {...(showNow && item.start < minute && minute < item.end ? { gone: nowY - top } : {})}
                />
              );
            })
          : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { position: "absolute", top: EDGE, left: 0, right: 0 },
  hour: { position: "absolute", left: 0, right: 0, flexDirection: "row" },
  rule: { flex: 1, height: StyleSheet.hairlineWidth },
  gap: { position: "absolute", right: 0, justifyContent: "center", alignItems: "flex-start", paddingLeft: SPACE.xs },
  free: { paddingHorizontal: SPACE.s - SPACE.xs },
  now: { position: "absolute", left: 0, right: 0, flexDirection: "row" },
  nowTime: { paddingHorizontal: 3, borderRadius: RADIUS.chip, alignSelf: "flex-start" },
  nowLine: { flex: 1, height: 2, marginTop: -1 },
});
