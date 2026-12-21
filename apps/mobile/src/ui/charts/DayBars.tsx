import { StyleSheet, useWindowDimensions, View } from "react-native";
import { Txt } from "../primitives/Text";
import { RADIUS, SPACE } from "../tokens/theme";
import { useScrub } from "./useScrub";
import { useTheme } from "../tokens/useTheme";

export interface DayBarsProps {
  title: string;
  /** One value per day, the first today. */
  values: readonly number[];
  color: string;
  /** The readout for a picked day, and for none. */
  describe(index: number): string;
  summary: string;
  /** Labels under some days. */
  axis: readonly { index: number; text: string }[];
  /** The bars' height; with `grow` the least, the bars then taking the height their column has (beside a heatmap). */
  height?: number;
  grow?: boolean;
}

/**
 * One bar per day in one colour (the cards due in the coming days). A tap on the bars picks a day: a 2 pt frame in `accentText`
 * stands around its column and the line above says its value; without a pick the line says the total. Every bar keeps its full
 * colour (review o3: dimmed around a pick, a day with 0 cards made the whole forecast look empty).
 */
export function DayBars({ title, values, color, describe, summary, axis, height = 56, grow = false }: DayBarsProps) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const scrub = useScrub(values.length);
  const max = Math.max(1, ...values);
  const picked = scrub.index;
  const readout = picked === null ? summary : describe(picked);
  return (
    <View style={[styles.stack, grow ? styles.grow : null]}>
      <View style={styles.head}>
        <Txt variant="label" tone="muted">
          {title}
        </Txt>
        <Txt variant="meta" tone="text" tabular style={styles.readout}>
          {readout}
        </Txt>
      </View>
      <View
        {...scrub.handlers}
        style={grow ? [styles.grow, { minHeight: height }] : { height }}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={`${title}: ${readout}`}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(e) =>
          scrub.pick(
            Math.max(
              0,
              Math.min(values.length - 1, (picked ?? -1) + (e.nativeEvent.actionName === "increment" ? 1 : -1)),
            ),
          )
        }
      >
        <View style={[styles.bars, { borderBottomColor: colors.border }]} pointerEvents="none">
          {values.map((value, i) => (
            <View key={i} style={styles.cell}>
              {/* The bar's share of the column by flex, so it follows the chart's height, fixed or grown. */}
              {value > 0 ? (
                <>
                  <View style={{ flex: 1 - value / max }} />
                  <View style={[styles.bar, { flex: value / max, backgroundColor: color }]} />
                </>
              ) : null}
              {picked === i ? <View style={[styles.picked, { borderColor: colors.accentText }]} /> : null}
            </View>
          ))}
        </View>
      </View>
      <View style={{ height: Math.round(18 * Math.min(1.6, Math.max(1, fontScale))) }}>
        {axis.map((a) => (
          <Txt
            key={a.index}
            variant="small"
            tone="muted"
            style={[styles.tick, { left: `${(a.index / values.length) * 100}%` }]}
          >
            {a.text}
          </Txt>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: SPACE.xs },
  grow: { flex: 1 },
  head: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", columnGap: SPACE.s },
  readout: { flexGrow: 1, flexShrink: 1, textAlign: "right" },
  // Each day's cell runs the chart's height, so a pick frames the whole column, an empty day too.
  bars: { flex: 1, flexDirection: "row", alignItems: "stretch", borderBottomWidth: StyleSheet.hairlineWidth },
  // A share of the chart's width: 1–2 pt between a phone's bars, about 10 between a wide iPad's.
  cell: { flex: 1, paddingHorizontal: "0.4%", justifyContent: "flex-end" },
  bar: { minHeight: 2, borderTopLeftRadius: RADIUS.mark, borderTopRightRadius: RADIUS.mark },
  picked: { position: "absolute", top: 0, bottom: 0, left: 0, right: 0, borderWidth: 2, borderRadius: RADIUS.cell },
  tick: { position: "absolute", top: 2 },
});
