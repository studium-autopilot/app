import type { AmountUnit } from "@studium-autopilot/core";
import { useEffect, useState } from "react";
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from "react-native";
import { amount, RADIUS, SHRINK, SPACE, textLine, textScale, Txt, useReduceMotion, useTheme } from "../../ui";
import {
  blockLines,
  blockScale,
  GAP,
  nameLines,
  OPEN_LABEL,
  pastPlan,
  semesterLabel,
  semesterLine,
  stretches,
  type PlanBlock,
  type PlanSemester,
} from "./planModel";

const DRAW_MS = 900;
/** Each semester starts after the one before it, all within the one drawing. */
const STAGGER = 0.09;
/** A column's padding and its block's edge and padding, left and right, and four points for what the estimate runs short. */
const BLOCK_SIDES = 17;
/** The row of the semesters' numbers over the columns: it grows with their text, which a fixed one shrank until nobody could read it. */
export const numbersRow = (fontScale: number): number => Math.ceil(textLine("label", fontScale)) + 4;
const EMPTY: readonly PlanSemester[] = [1, 2, 3, 4, 5, 6].map((n) => ({ n, blocks: [] }));

/**
 * A model plan drawn to scale: a column per semester, a block per module as high as its ECTS (in a
 * Staatsexamen all alike), in the app's module colours; what
 * the student still chooses is dashed, and semesters that wait for the Variante are one quiet area. Once their semester is
 * known, it alone keeps its colours. A new plan is laid down semester by semester. `plan` null: the area it will fill, on an iPad
 * its columns.
 */
export function PlanChart({
  plan,
  id,
  now,
  height,
  names,
  numbered = true,
  empty = "",
  unit: counted = "ects",
}: {
  plan: readonly PlanSemester[] | null;
  /** Another id is another plan, and drawn anew. */
  id: string;
  /** The student's semester, ringed. */
  now: number | null;
  height: number;
  /** Blocks name their module, not only its code (an iPad). */
  names: boolean;
  /** The semesters' numbers over the columns, which a strip has no room for. */
  numbered?: boolean;
  /** What the area says while there is no plan. */
  empty?: string;
  /** What the programme counts (`unitOf`). */
  unit?: AmountUnit;
}) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const reduce = useReduceMotion();
  const [drawn] = useState(() => new Animated.Value(0));
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (reduce) return drawn.setValue(1);
    drawn.setValue(0);
    Animated.timing(drawn, {
      toValue: 1,
      duration: DRAW_MS,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  }, [id, reduce, drawn]);
  const columns = plan ?? EMPTY;
  const area = height - (numbered ? numbersRow(fontScale) : 0);
  const { scale, gap } = blockScale(columns, area, counted);
  const inside = width / columns.length - GAP - BLOCK_SIDES;
  const inPlan = columns.some((column) => column.n === now);
  const total = columns.reduce((sum, c) => sum + c.blocks.reduce((s, b) => s + b.ects, 0), 0);
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={
        plan
          ? [
              `Musterstudienplan: ${columns.length} Semester, ${amount(total, counted)}`,
              names && !pastPlan(plan, now) ? semesterLine(plan, now ?? 1) : null,
            ]
              .filter(Boolean)
              .join(". ")
          : empty
      }
      style={[styles.chart, { height }]}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
    >
      {(plan ? stretches(plan, now) : names ? EMPTY.map((semester) => [semester]) : [[...EMPTY]]).map((stretch) => {
        const [first] = stretch;
        if (!first) return null;
        const from = Math.min((first.n - 1) * STAGGER, 0.6);
        const steps = { inputRange: [from, from + 0.4], extrapolate: "clamp" } as const;
        const shown = drawn.interpolate({ ...steps, outputRange: [0, 1] });
        const rise = drawn.interpolate({ ...steps, outputRange: [18, 0] });
        const waits = !plan || stretch.length > 1 || (first.blocks.length > 0 && first.blocks.every((b) => b.open));
        return (
          <View key={first.n} style={[styles.column, { flex: stretch.length }]}>
            {numbered ? (
              <View style={styles.labels}>
                {stretch.map(({ n }) => (
                  <View key={n} style={[styles.label, { height: numbersRow(fontScale) }]}>
                    <Txt
                      variant={now === n ? "label" : "small"}
                      tone={now === n ? "accentText" : "muted"}
                      tabular
                      fit={0.7}
                    >
                      {semesterLabel(n, now, width / columns.length / textScale("label", fontScale))}
                    </Txt>
                  </View>
                ))}
              </View>
            ) : null}
            <View style={[styles.track, { height: area }]}>
              <Animated.View style={{ gap, opacity: shown, transform: [{ translateY: rise }] }}>
                {waits ? (
                  <View style={[styles.waits, { height: area - 5, backgroundColor: colors.surface2 }]}>
                    {(plan && names) || stretch.length > 1 ? (
                      <Txt variant="small" tone="muted" center hyphens={false}>
                        {plan ? OPEN_LABEL : empty}
                      </Txt>
                    ) : null}
                  </View>
                ) : (
                  first.blocks.map((block) => (
                    <Block
                      key={block.key}
                      block={block}
                      height={Math.max(gap === GAP ? 4 : 2, block.size * scale - gap)}
                      room={names ? inside : 0}
                      quiet={inPlan && now !== first.n}
                    />
                  ))
                )}
              </Animated.View>
              {plan && now === first.n ? <View style={[styles.ring, { borderColor: colors.accentText }]} /> : null}
            </View>
          </View>
        );
      })}
      {plan || !names ? null : (
        <View pointerEvents="none" style={styles.over}>
          <View style={[styles.sentence, { backgroundColor: colors.card }]}>
            <Txt variant="body" tone="muted" center hyphens={false}>
              {empty}
            </Txt>
          </View>
        </View>
      )}
    </View>
  );
}

function Block({
  block,
  height,
  room,
  quiet,
}: {
  block: PlanBlock;
  height: number;
  /** The width its name has; 0 where the plan names no modules. */
  room: number;
  /** Not the student's semester: without its colour. */
  quiet: boolean;
}) {
  const theme = useTheme();
  const colour = theme.moduleColour(block.colour);
  const { fontScale } = useWindowDimensions();
  const chosen = block.code !== null;
  // What stands whole: no word broken inside, no line cut by the block's edge. At full size by the estimate, so `fit` has its shrinking left.
  const most = nameLines(height, fontScale);
  const lines = room > 0 && most > 0 ? blockLines(block, (room * SHRINK) / fontScale, most) : [];
  return (
    <View
      style={[
        styles.block,
        { height },
        chosen
          ? quiet
            ? { backgroundColor: theme.colors.surface2, borderLeftColor: theme.colors.borderStrong }
            : { backgroundColor: theme.tint(colour, "lecture", theme.colors.card), borderLeftColor: colour }
          : { borderColor: theme.colors.borderStrong, borderWidth: 1, borderLeftWidth: 1, borderStyle: "dashed" },
      ]}
    >
      {lines.map((line, i) => (
        <Txt key={i} variant="small" tone={chosen && !quiet ? "text" : "muted"} fit={SHRINK} hyphens={false}>
          {line}
        </Txt>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  chart: { flexDirection: "row", gap: GAP },
  column: { minWidth: 0 },
  labels: { flexDirection: "row" },
  label: { flex: 1, alignItems: "center" },
  track: { padding: 2.5, overflow: "hidden" },
  ring: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, borderWidth: 1.5, borderRadius: RADIUS.box },
  waits: { borderRadius: RADIUS.box, alignItems: "center", justifyContent: "center", padding: 4 },
  over: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
  sentence: { borderRadius: RADIUS.box, paddingHorizontal: SPACE.l, paddingVertical: SPACE.m },
  block: {
    borderRadius: RADIUS.box,
    borderLeftWidth: 3,
    paddingLeft: 4,
    paddingRight: 1,
    paddingVertical: 1,
    justifyContent: "flex-start",
    overflow: "hidden",
  },
});
