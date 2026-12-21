import { StyleSheet, View, type DimensionValue, type ViewStyle } from "react-native";
import type { ExamColours } from "./examSeason";
import { markLook, type MarkLook } from "./seasonMarks";
import type { LaneMark, LaneSizes, LaneWindow, SeasonLane } from "./seasonLanes";

import { RADIUS } from "../tokens/theme";
import { useTheme } from "../tokens/useTheme";

/** A share of the chart's width as a percent, held to the chart. */
export const pct = (share: number): DimensionValue => `${(Math.max(0, Math.min(1, share)) * 100).toFixed(3)}%`;

/** How far an open start's outline lies left of the card, so its frame there is cut off. */
const OPEN = 8;

/**
 * A bar from `from` to `to`, its outline `outset` points outside both ends; one that began before the card's first day runs on
 * past its edge (no outline there, square corners), drawn whole and cut, as iOS dashes only an outline of one width all round.
 */
function Run({
  from,
  to,
  outset,
  openStart,
  top,
  height,
  style,
}: {
  from: number;
  to: number;
  outset: number;
  openStart: boolean;
  top: number;
  height: number;
  style: ViewStyle;
}) {
  return (
    <View style={[styles.run, { left: pct(from), width: pct(to - from), top, height }]}>
      <View
        style={[
          styles.clip,
          { left: openStart ? 0 : -outset, right: -outset, overflow: openStart ? "hidden" : "visible" },
        ]}
      >
        <View style={[styles.fill, { left: openStart ? -OPEN : 0 }, style]} />
      </View>
    </View>
  );
}

/**
 * What a lane stands on, under today's line: the hairline that ties its first window to its band, the windows as bars (amber
 * while ahead or open, the neutral mark once closed, a dashed outline while estimated), and the period's band, its edge in the
 * exam's mark (dashed while estimated).
 */
export function LaneGround({ lane, sizes, colours: c }: { lane: SeasonLane; sizes: LaneSizes; colours: ExamColours }) {
  const { colors } = useTheme();
  const { period } = lane;
  const middle = sizes.band / 2;
  const bar = (w: LaneWindow): ViewStyle => {
    const colour = w.window.registration.phase === "closed" ? c.windowPast : c.window;
    return {
      backgroundColor: w.estimated ? colors.card : colour,
      borderColor: colour,
      borderWidth: w.estimated ? 1 : 0,
      borderStyle: w.estimated ? "dashed" : "solid",
      borderRadius: sizes.bar / 2,
    };
  };
  const estimated = period?.period.estimated === true;
  return (
    <>
      {lane.tie ? (
        <View
          style={[
            styles.tie,
            {
              top: middle,
              left: pct(lane.tie.from),
              width: pct(lane.tie.to - lane.tie.from),
              backgroundColor: colors.faint,
            },
          ]}
        />
      ) : null}
      {lane.windows.map((w) => (
        <Run
          key={w.window.registration.event.id}
          from={w.window.from}
          to={w.window.to}
          outset={0}
          openStart={w.openStart}
          top={middle - sizes.bar / 2}
          height={sizes.bar}
          style={bar(w)}
        />
      ))}
      {period ? (
        <Run
          from={period.from}
          to={period.to}
          outset={sizes.out}
          openStart={lane.openStart}
          top={0}
          height={sizes.band}
          style={{
            backgroundColor: c.period,
            borderColor: estimated ? c.exam : c.periodEdge,
            borderStyle: estimated ? "dashed" : "solid",
            borderWidth: 1,
            borderRadius: RADIUS.chip,
          }}
        />
      ) : null}
    </>
  );
}

/** A day's mark on its halo of the card's colour, centred on `at` (the legend passes none and gets the swatch alone). */
export function MarkDot({ look, halo, at, top }: { look: MarkLook; halo: number; at?: number; top?: number }) {
  const { colors } = useTheme();
  const outer = look.size + 2 * halo;
  const place: ViewStyle | null =
    at === undefined
      ? null
      : { position: "absolute", left: pct(at), marginLeft: -outer / 2, top: (top ?? 0) - outer / 2 };
  return (
    <View
      style={[
        styles.halo,
        place,
        {
          width: outer,
          height: outer,
          borderRadius: look.square ? RADIUS.mark : outer / 2,
          backgroundColor: colors.card,
        },
      ]}
    >
      <View
        style={{
          width: look.size,
          height: look.size,
          borderRadius: look.square ? RADIUS.hair : look.size / 2,
          backgroundColor: look.fill,
          borderColor: look.edge,
          borderWidth: look.edgeWidth,
        }}
      />
    </View>
  );
}

/**
 * A lane's drawn days (`drawnMarks`), over today's line (`lineLayers`): an exam on today's day stands on the line, its halo
 * parting it from the line.
 */
export function LaneMarks({
  marks,
  sizes,
  colours: c,
}: {
  marks: readonly LaneMark[];
  sizes: LaneSizes;
  colours: ExamColours;
}) {
  const { colors } = useTheme();
  return (
    <>
      {marks.map((m) => (
        <MarkDot
          key={`${m.exam.event.id}-${m.state}`}
          look={markLook({ state: m.state, interim: m.exam.interimTest }, c, colors.card, sizes.dot, sizes.ring)}
          halo={sizes.halo}
          at={m.at}
          top={sizes.band / 2}
        />
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  tie: { position: "absolute", height: StyleSheet.hairlineWidth },
  run: { position: "absolute", minWidth: 3 },
  clip: { position: "absolute", top: 0, bottom: 0 },
  fill: { position: "absolute", top: 0, bottom: 0, right: 0 },
  halo: { alignItems: "center", justifyContent: "center" },
});
