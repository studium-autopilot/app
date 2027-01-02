import type { GridItem, IsoDate, Session, WeekGrid } from "@studium-autopilot/core";
import { useMemo, useState, type ComponentRef, type Ref } from "react";
import { StyleSheet, useWindowDimensions, View, type LayoutChangeEvent } from "react-native";
import { GridBox } from "./GridBox";
import { ParallelBox } from "./ParallelBox";
import { textLine, textScale, Txt } from "../primitives/Text";
import { useTheme } from "../tokens/useTheme";
import { DayNames, FreeDay, NowDot, NowLine, TodayBand } from "./WeekDays";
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

export interface WeekGridViewProps {
  grid: WeekGrid;
  today: IsoDate;
  /** The minute of the day, marked in today's column. */
  minute?: number;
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
  /** The hours under the days' names, for who must know where they stand. */
  bodyRef?: Ref<ComponentRef<typeof View>>;
}

/**
 * Monday to Friday (plus weekend days with sessions) as a grid, always; today's column a band of lamplight with the time of day
 * in it, the session of now ringed, the sessions of the week's days gone by in paler colours.
 */
export function WeekGridView({
  grid,
  today,
  minute,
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
  bodyRef,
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
  const usual = (item: GridItem) => usualOf?.(item) ?? null;
  const column = grid.days.indexOf(today);
  const now =
    column >= 0 && columnWidth > 0 && minute !== undefined && minute >= grid.startMinute && minute <= grid.endMinute
      ? { left: axis + column * columnWidth, y: scaleY(scale, minute) + LINE_TOP }
      : null;
  const past = (date: IsoDate) => column >= 0 && date < today;
  const step = compact && hourHeight < 36 ? 2 : 1;

  return (
    <View onLayout={onLayout}>
      <TodayBand days={grid.days} today={today} axis={axis} columnWidth={columnWidth} />
      <DayNames days={grid.days} today={today} axis={axis} />
      <View ref={bodyRef} collapsable={false} style={{ height: bodyHeight + 8 }}>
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
        {columnWidth > 0
          ? grid.days.map((day, i) =>
              grid.items.some((item) => item.column === i) ? null : (
                <FreeDay key={day} left={axis + i * columnWidth} width={columnWidth} />
              ),
            )
          : null}
        {now ? <NowLine y={now.y} left={now.left + BOX_INSET} width={columnWidth - 2 * BOX_INSET - 1} /> : null}
        {drawn.map((one, index) => {
          if (one.kind === "many") {
            const { items, top, left, width: boxWidth, height } = drawnBox(one);
            const first = items[0]!;
            return (
              <ParallelBox
                key={`group-${first.date}-${first.blockStart}-${index}`}
                items={items}
                past={past(first.date)}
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
              past={past(item.date)}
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
        {now ? <NowDot {...now} /> : null}
      </View>
    </View>
  );
}

/** The hour lines lie this far into the grid's body, so the first hour's number has room above its line. */
const LINE_TOP = 4;

const styles = StyleSheet.create({
  hourLine: { position: "absolute", right: 0, borderTopWidth: StyleSheet.hairlineWidth },
  hourLabel: { position: "absolute", left: 0, textAlign: "right" },
});
