import { Pressable, StyleSheet, View } from "react-native";
import { openPage } from "../../../runtime/navigation";
import { joinParts, SPACE, Txt, useTheme } from "../../../ui";
import type { PanoramaNumber } from "./numberModel";

/** From this width on a number and its words share one line. */
const ONE_LINE = 900;
/** Lernen says the longest number ("2 Std. 35 Min."). */
const SHARE = { learn: 1.2, ects: 0.9, grade: 1 } as const;

export interface NumbersProps {
  numbers: readonly PanoramaNumber[];
  width: number;
  /** Where the words begin, as the greeting's do. */
  inset: number;
  /** Large text: a row each. */
  stacked: boolean;
}

/** The row under the picture: each number below its place in it, and each opens its page. */
export function Numbers({ numbers, width, inset, stacked }: NumbersProps) {
  const { colors } = useTheme();
  const wide = stacked || width >= ONE_LINE;
  const roomy = wide || width >= 600;
  return (
    <View style={stacked ? null : styles.row}>
      {numbers.map(({ key, title, inWords, line, more, goal, label, href }, i) => (
        <Pressable
          key={key}
          onPress={() => openPage(href)}
          accessibilityRole="button"
          accessibilityLabel={label}
          style={({ pressed }) => [
            styles.cell,
            stacked ? null : { flex: SHARE[key], minWidth: 0 },
            wide ? styles.wide : null,
            {
              paddingLeft: i === 0 || stacked ? inset : roomy ? SPACE.l : SPACE.m,
              borderColor: colors.border,
              backgroundColor: pressed ? colors.surface2 : colors.card,
            },
            i === 0 ? null : stacked ? styles.lineOver : styles.lineBefore,
          ]}
        >
          <View style={styles.title}>
            <Txt variant={inWords ? "denseTitle" : "section"} tabular fit={inWords || stacked ? undefined : 0.85}>
              {title}
            </Txt>
            {goal && !wide ? (
              <Txt variant="small" tone="muted" tabular>
                {goal}
              </Txt>
            ) : null}
          </View>
          {line ? (
            <Txt variant="meta" tone="muted" style={styles.line}>
              {joinParts(line, roomy ? more : null, wide ? goal : null)}
            </Txt>
          ) : null}
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "stretch" },
  cell: { paddingTop: SPACE.s, paddingBottom: SPACE.s, paddingRight: SPACE.xs },
  wide: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", columnGap: SPACE.m },
  // A goal that finds no room beside its grade goes under it.
  title: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", columnGap: SPACE.xs, flexShrink: 1 },
  line: { flexShrink: 1 },
  lineBefore: { borderLeftWidth: StyleSheet.hairlineWidth },
  lineOver: { borderTopWidth: StyleSheet.hairlineWidth },
});
