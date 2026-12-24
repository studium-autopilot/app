import { StyleSheet, View } from "react-native";
import { Txt } from "../primitives/Text";
import { useTheme } from "../tokens/useTheme";
import { RADIUS } from "../tokens/radius";

export type GradeMarkKind = "overall" | "part" | "target" | "needed";

export interface GradeMark {
  value: number;
  kind: GradeMarkKind;
}

const MARK = 14;
/** The room over and under the bar for the marks that point at it, and the bar between. */
const POINTER = 14;
const BAR = 8;

/**
 * A grade scale from the best grade (left) to the pass limit with ticks where the caller puts them (the whole grades; on the
 * points scale, 18 down to 4, where its Notenstufen begin), and marks on it: the grade as a filled dot and its parts as small
 * open dots on the bar, the target as an upright line that ends on it from above, the mean still needed as a triangle pointing
 * at it from below. Those two are often a few hundredths apart ("Zielnote 2,0", "nötig 1,96"), so they never share a side. The
 * screen names the marks in a line below; the shapes match it.
 */
export function GradeScale({
  best,
  worst,
  ticks,
  marks,
  tickLabel,
  accessibilityLabel,
}: {
  /** The left end; above `worst` on the points scale. */
  best: number;
  worst: number;
  ticks: readonly number[];
  marks: readonly GradeMark[];
  tickLabel: (value: number) => string;
  accessibilityLabel: string;
}) {
  const { colors } = useTheme();
  const at = (value: number) =>
    `${(Math.max(0, Math.min(1, (value - best) / (worst - best))) * 100).toFixed(2)}%` as const;
  // The dot of the grade last, so it sits on top where marks meet.
  const order: Readonly<Record<GradeMarkKind, number>> = { part: 0, target: 1, needed: 2, overall: 3 };
  return (
    <View style={styles.scale} accessible accessibilityLabel={accessibilityLabel}>
      <View style={styles.lane}>
        <View style={[styles.track, { backgroundColor: colors.track, borderColor: colors.trackBorder }]} />
        {ticks.map((value) => (
          <View key={value} style={[styles.tick, { left: at(value), backgroundColor: colors.borderStrong }]} />
        ))}
        {[...marks]
          .sort((a, b) => order[a.kind] - order[b.kind])
          .map((mark, index) => (
            <View key={index} style={[styles.anchor, SIDE[mark.kind], { left: at(mark.value) }]}>
              <Mark kind={mark.kind} />
            </View>
          ))}
      </View>
      <View style={styles.labels}>
        {ticks.map((value) => (
          <View key={value} style={[styles.anchor, { left: at(value) }]}>
            <Txt variant="small" tone="muted" tabular center style={styles.tickLabel}>
              {tickLabel(value)}
            </Txt>
          </View>
        ))}
      </View>
    </View>
  );
}

/** The shape of one kind of mark, also for the legend under the scale. */
export function Mark({ kind }: { kind: GradeMarkKind }) {
  const { colors } = useTheme();
  switch (kind) {
    case "overall":
      return <View style={[styles.dot, { backgroundColor: colors.accentText, borderColor: colors.card }]} />;
    case "part":
      return <View style={[styles.small, { backgroundColor: colors.card, borderColor: colors.muted }]} />;
    case "target":
      return <View style={[styles.line, { backgroundColor: colors.text }]} />;
    case "needed":
      return <View style={[styles.pointer, { borderBottomColor: colors.accentText }]} />;
  }
}

const styles = StyleSheet.create({
  scale: { paddingHorizontal: MARK / 2, gap: 2 },
  lane: { height: 2 * POINTER + BAR, justifyContent: "center" },
  track: { height: BAR, borderRadius: RADIUS.pill, borderWidth: StyleSheet.hairlineWidth },
  tick: { position: "absolute", top: POINTER - 2, bottom: POINTER - 2, width: 1, marginLeft: -0.5 },
  anchor: {
    position: "absolute",
    top: 0,
    bottom: 0,
    width: 0,
    alignItems: "center",
    justifyContent: "center",
    overflow: "visible",
  },
  labels: { height: 16 },
  tickLabel: { width: 40 },
  dot: { width: MARK, height: MARK, borderRadius: MARK / 2, borderWidth: 2 },
  small: { width: 10, height: 10, borderRadius: RADIUS.pill, borderWidth: 2 },
  line: { width: 3, height: 16, borderRadius: RADIUS.pill },
  /** A triangle drawn with borders, its tip up. */
  pointer: {
    width: 0,
    height: 0,
    borderLeftWidth: 6,
    borderRightWidth: 6,
    borderBottomWidth: 10,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
  },
  above: { bottom: POINTER, justifyContent: "flex-end" },
  below: { top: POINTER + BAR + 1, justifyContent: "flex-start" },
});

/** Which side of the bar a mark stands on; the grade and its parts lie on the bar. */
const SIDE = { overall: null, part: null, target: styles.above, needed: styles.below } as const;
