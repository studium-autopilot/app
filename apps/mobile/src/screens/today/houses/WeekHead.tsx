import type { IsoDate, WeekGrid } from "@studium-autopilot/core";
import { useIsFocused } from "expo-router/react-navigation";
import { useMemo, useState, type ReactNode } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { dayOfMonth, RADIUS, RIVER, SPACE, textLine, Txt, useLayout, useReduceMotion, weekdayShort } from "../../../ui";
import { SmallScene } from "../scene/SmallScene";
import type { SkyNow } from "../scene/useSky";
import { houseShapes } from "./houseShapes";
import { weekDays } from "./weekDays";

/** The roofs' height over the eaves, in the drawing's units. */
const ROOFS = 34;
const LARGE_TEXT = 1.15;

export interface WeekHeadProps {
  title: string;
  grid: WeekGrid;
  today: IsoDate;
  sky: SkyNow;
  /** The hours' gutter left of Monday. */
  axis: number;
  /** The head's width in its first frame; then it is measured. */
  firstWidth: number;
  /** ‹ › and what stands before them, in the sky's ink. */
  switches: ReactNode;
  /** Beside the title where there is room for it. */
  beside?: ReactNode;
  /** Under the title: the exercise groups still to choose. */
  children?: ReactNode;
  onHeight?: (height: number) => void;
}

/**
 * The week card's head: a street of Tübingen houses, one over each day's column, the day's name on its front and its sessions
 * the floors below. Today's has its lights on and the sun or the moon over the street; the shutters of the days gone by are
 * closed, and where a day has no session a cat sleeps on the roof.
 */
export function WeekHead(props: WeekHeadProps) {
  const { title, grid, today, sky, axis, firstWidth, switches, beside, children, onHeight } = props;
  const { regular, pad } = useLayout();
  const { fontScale } = useWindowDimensions();
  const focused = useIsFocused();
  const still = useReduceMotion();
  const s = regular ? 1.1 : 1;
  const name = regular ? "meta" : "label";
  const front = Math.round(textLine(name, fontScale) + SPACE.s);
  const [size, setSize] = useState({ width: Math.round(firstWidth), height: Math.round(40 + ROOFS * s + front) });
  const { width, height } = size;
  const { light } = sky;
  const { shapes, inks, days } = useMemo(() => {
    const columns = { start: pad + axis, width: Math.max(0, width - 2 * pad - axis) / Math.max(1, grid.days.length) };
    const drawn = weekDays(grid, today, columns);
    return { ...houseShapes({ width, height, s, front }, light, drawn), days: drawn };
  }, [grid, today, width, height, s, front, light, pad, axis]);
  const frame = useMemo(() => ({ width, height, s, ground: height, left: 0 }), [width, height, s]);
  // The sky's light is now's: in another week it has neither sun nor moon.
  const here = grid.days.includes(today);
  // At a large text size a phone's title takes their place.
  const room = regular || fontScale <= LARGE_TEXT;
  const orb = { x: width * (regular ? 0.52 : 0.6), y: 25 * s };
  return (
    <View
      onLayout={(event) => {
        const { width: w, height: h } = event.nativeEvent.layout;
        const next = { width: Math.round(w), height: Math.round(h) };
        setSize((last) => (last.width === next.width && last.height === next.height ? last : next));
        onHeight?.(h);
      }}
    >
      <View style={styles.picture}>
        <SmallScene
          frame={frame}
          sky={sky}
          orb={here && room ? orb : null}
          // In another week "Heute" stands where the cloud was.
          cloud={{ x: here ? orb.x + 36 * s : width * 0.4, y: orb.y + 9 * s }}
          words={width * 0.5}
          shapes={shapes}
          moving={focused && !still}
        />
      </View>
      <View style={[styles.words, { paddingHorizontal: pad, paddingTop: regular ? SPACE.m : SPACE.s }]}>
        <View style={styles.line}>
          <Txt variant="metric" style={[styles.title, { color: light.ink }]}>
            {title}
          </Txt>
          <View style={styles.beside}>{beside}</View>
          {switches}
        </View>
        {children}
      </View>
      <View style={{ height: ROOFS * s + front }} />
      {days.map(({ x, width: wide, state }, i) => {
        const day = grid.days[i];
        if (day === undefined) return null;
        return (
          <View key={day} style={[styles.front, { left: x, width: wide, height: front }]}>
            <View style={state === "today" ? [styles.plate, { backgroundColor: RIVER.flagEdge }] : null}>
              <Txt variant={name} weight="semibold" tabular numberOfLines={1} style={{ color: inks[i] }}>
                {`${weekdayShort(day)} ${dayOfMonth(day)}.`}
              </Txt>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  picture: { position: "absolute", left: 0, top: 0 },
  words: { gap: SPACE.xs },
  line: { flexDirection: "row", alignItems: "center", gap: SPACE.m },
  title: { flexShrink: 1 },
  beside: { flex: 1, minWidth: 0, alignItems: "flex-start" },
  front: { position: "absolute", bottom: 0, alignItems: "center", justifyContent: "center" },
  plate: { borderRadius: RADIUS.box, paddingHorizontal: 6, paddingVertical: 1 },
});
