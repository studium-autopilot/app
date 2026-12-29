import type { GridItem, IsoDate, Session, WeekGrid } from "@studium-autopilot/core";
import { useMemo, useState, type ReactNode } from "react";
import { StyleSheet, useWindowDimensions, View, type LayoutChangeEvent } from "react-native";
import { dayOfMonth, weekdayShort } from "../text/format";
import { GridBox } from "./GridBox";
import { ParallelBox } from "./ParallelBox";
import { textLine, textScale, Txt } from "../primitives/Text";
import { enclosing } from "../tokens/radius";
import { RADIUS, SPACE } from "../tokens/theme";
import { useTheme } from "../tokens/useTheme";
import { boxNeed, roomStyleFor, twinsOf } from "./weekBoxes";
import {
  BOX_INSET,
  crowdedScale,
  drawnBox,
  evenScale,
  filledScale,
  hourAxis,
  hourLabelTop,
  place,
  ROOM_GROWTH,
  scaleHeight,
  scaleY,
} from "./weekPlacement";

/** Where the grid has its columns and hours, for what a caller draws behind or over the sessions. */
export interface GridPlace {
  /** The hours' gutter left of the first column. */
  axis: number;
  columnWidth: number;
  /** Where the last hour ends. */
  bottom: number;
  /** A minute of the day on the grid. */
  y: (minute: number) => number;
}

export interface WeekGridViewProps {
  grid: WeekGrid;
  today: IsoDate;
  /** The module's short name for a session, which every box shows (Philip, 16.11.: no legend of the modules). */
  nameOf: (item: GridItem) => string;
  /**
   * Points per hour at the text size (`hourAtSize`: 38 on an iPhone, 44 on an iPad at the default size); the least where the grid
   * fills `fillHeight`.
   */
  hourHeight?: number;
  /** The grid's hours fill this many points (Heute in iPad landscape: the week down to the bottom of the screen). */
  fillHeight?: number;
  compact?: boolean;
  /** Boxes headed by the module's short name instead of the code (an iPhone's week). */
  names?: boolean;
  /**
   * The hours grow, all alike, until every box names its module, and for rooms by `roomGrowth` at most (`crowdedScale`); where
   * the grid fills `fillHeight` they share it instead.
   */
  growCrowded?: boolean;
  /** How far rooms may grow the hours: a third (`ROOM_GROWTH`), or 1 where every point of the first screen counts (an iPhone). */
  roomGrowth?: number;
  usualOf?: (item: GridItem) => Session["usual"] | null;
  onPressItem?: (item: GridItem) => void;
  /** Sessions side by side that share one box because each would be too narrow for its code. */
  onPressGroup?: (items: readonly GridItem[]) => void;
  /**
   * The grid's width until it is measured, so the sessions are drawn from the first frame: unmeasured, the grid drew its days
   * and hours without a session (the iPad shot under ≡, review o2).
   */
  initialWidth?: number;
  /** Drawn behind the sessions in place of the days' names and today's tint: the caller heads the columns itself. */
  behind?: (place: GridPlace) => ReactNode;
  /** Drawn over the sessions. */
  over?: (place: GridPlace) => ReactNode;
}

/** Monday to Friday (plus weekend days with sessions) as a grid, always; today's column tinted, "jetzt" as a ring. */
export function WeekGridView({
  grid,
  today,
  nameOf,
  hourHeight = 40,
  fillHeight,
  compact = false,
  names = false,
  growCrowded = false,
  roomGrowth = ROOM_GROWTH,
  usualOf,
  onPressItem,
  onPressGroup,
  initialWidth = 0,
  behind,
  over,
}: WeekGridViewProps) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const [width, setWidth] = useState(initialWidth);
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);
  const hours: number[] = [];
  for (let m = grid.startMinute; m <= grid.endMinute; m += 60) hours.push(m);
  // The last line closes the grid unlabelled; the hour before it is the latest number.
  // The size the boxes draw their text at, over the 12 pt they are measured at (`gridBoxContent`).
  const grow = textScale("small", fontScale);
  const gutter = hourAxis(grid.endMinute / 60 - 1, names, grow);
  const axis = gutter.width;
  const labelLine = textLine("small", fontScale);
  const columnWidth = width > axis ? (width - axis) / grid.days.length : 0;
  const twins = useMemo(() => twinsOf(grid.items), [grid.items]);
  // One room form for every box of the grid, by the columns' width (`roomStyleFor`).
  const roomStyle = roomStyleFor(columnWidth);
  const needed = (items: readonly GridItem[], boxWidth: number) =>
    boxNeed(items, boxWidth, nameOf, names, twins, roomStyle, grow);
  // Where the grid fills a height (iPad landscape, the week down to ≡) the hours share it alike and grow no further.
  const scale =
    fillHeight !== undefined
      ? filledScale(grid, fillHeight, hourHeight)
      : growCrowded && columnWidth > 0
        ? crowdedScale(grid, columnWidth, hourHeight, axis, needed, roomGrowth, grow)
        : evenScale(grid, hourHeight);
  const bodyHeight = scaleHeight(scale);
  const drawn = columnWidth > 0 ? place(grid, columnWidth, scale, axis, grow) : [];
  const spot: GridPlace | null =
    columnWidth > 0
      ? { axis, columnWidth, bottom: bodyHeight + LINE_TOP, y: (minute) => scaleY(scale, minute) + LINE_TOP }
      : null;
  const usual = (item: GridItem) => usualOf?.(item) ?? null;
  const step = compact && hourHeight < 36 ? 2 : 1;

  return (
    <View style={styles.wrap}>
      <View onLayout={onLayout}>
        {behind ? null : (
          <View style={[styles.header, { marginLeft: axis }]}>
            {grid.days.map((day) => {
              const isToday = day === today;
              return (
                <View key={day} style={[styles.dayHead, isToday ? { backgroundColor: colors.todaySoft } : null]}>
                  <Txt variant="caps" tone={isToday ? "accentText" : "muted"} numberOfLines={1}>
                    {weekdayShort(day)} {dayOfMonth(day)}.
                  </Txt>
                </View>
              );
            })}
          </View>
        )}
        <View style={{ height: bodyHeight + 8 }}>
          {spot && behind ? behind(spot) : null}
          {hours.map((m) => (
            <View
              key={m}
              style={[styles.hourLine, { top: scaleY(scale, m) + LINE_TOP, left: axis, borderColor: colors.border }]}
            />
          ))}
          {hours.map((m, i) =>
            i % step === 0 && i < hours.length - 1 ? (
              // One line, never a digit over a digit (`hourAxis` makes the room; `fit` only catches what its estimate missed).
              <Txt
                key={`l${m}`}
                variant="small"
                tone="faint"
                tabular
                fit
                style={[
                  styles.hourLabel,
                  { top: hourLabelTop(scaleY(scale, m) + LINE_TOP, labelLine), width: gutter.label },
                ]}
              >
                {String(m / 60)}
              </Txt>
            ) : null,
          )}
          {grid.days.map((day, i) =>
            day === today && !behind ? (
              <View
                key={day}
                style={[
                  styles.todayColumn,
                  {
                    left: axis + i * columnWidth,
                    width: columnWidth,
                    height: bodyHeight,
                    backgroundColor: colors.todaySoft,
                  },
                ]}
              />
            ) : null,
          )}
          {drawn.map((one, index) => {
            if (one.kind === "many") {
              const { items, top, left, width: boxWidth, height } = drawnBox(one);
              const first = items[0]!;
              return (
                <ParallelBox
                  key={`group-${first.date}-${first.blockStart}-${index}`}
                  items={items}
                  nameOf={nameOf}
                  named={names}
                  roomStyle={roomStyle}
                  top={top}
                  left={left}
                  width={boxWidth}
                  height={height}
                  onPress={onPressGroup}
                />
              );
            }
            const { item, top, left, width: boxWidth, height } = one.box;
            return (
              <GridBox
                key={`${item.seriesId}-${item.date}-${index}`}
                item={item}
                name={nameOf(item)}
                top={top}
                left={left}
                width={boxWidth}
                height={height}
                named={names}
                roomStyle={roomStyle}
                twin={twins.has(item)}
                usual={usual(item)}
                onPress={onPressItem}
              />
            );
          })}
          {spot && over ? over(spot) : null}
        </View>
      </View>
    </View>
  );
}

/** The hour lines lie this far into the grid's body, so the first hour's number has room above its line. */
const LINE_TOP = 4;

const styles = StyleSheet.create({
  wrap: { gap: SPACE.m },
  header: { flexDirection: "row", marginBottom: 2 },
  dayHead: { flex: 1, alignItems: "center", paddingVertical: 4, borderRadius: RADIUS.day },
  hourLine: { position: "absolute", right: 0, borderTopWidth: StyleSheet.hairlineWidth },
  hourLabel: { position: "absolute", left: 0, textAlign: "right" },
  // Concentric with the boxes it holds: rounded at 4 behind boxes rounded at 5, it was the squarer of the two (review 18.11.).
  todayColumn: { position: "absolute", top: 4, borderRadius: enclosing(RADIUS.box, BOX_INSET) },
});
