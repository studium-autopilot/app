import { Fragment } from "react";
import { StyleSheet, View } from "react-native";
import { Txt } from "../../ui/Text";
import { RADIUS, SPACE } from "../../ui/theme";
import { useTheme } from "../../ui/useTheme";
import type { RuleGroup, RuleLine } from "./rules";
import { partRuns } from "../../ui/format";

/**
 * Rules as Obsidian's "Regeln" cards wrote them, per group its title and its lines, each line with its own paragraphs and pages
 * under it, so it is clear which source says what (review, 11.11.: four sources pooled under a group left that to guessing).
 * Lines in a row that rest on the same sources name them once, under the last. "geschätzt" follows a line in the deadline
 * colour. Hairlines between groups, starting where the text does (`inset`).
 */
export function RuleList({ groups, inset }: { groups: readonly RuleGroup[]; inset: number }) {
  const { colors } = useTheme();
  return (
    <>
      {groups.map((group, index) => (
        <Fragment key={group.title}>
          {index > 0 ? <View style={[styles.hairline, { backgroundColor: colors.border, marginLeft: inset }]} /> : null}
          <View style={[styles.group, { paddingHorizontal: inset }]}>
            <Txt variant="rowTitle">{group.title}</Txt>
            {group.lines.map((rule, line) => (
              <Line key={rule.text} rule={rule} cite={rule.sources !== group.lines[line + 1]?.sources} />
            ))}
          </View>
        </Fragment>
      ))}
    </>
  );
}

function Line({ rule, cite }: { rule: RuleLine; cite: boolean }) {
  const [text, estimated] = partRuns([rule.text, rule.basis === "geschätzt" && "geschätzt"]);
  const { colors } = useTheme();
  return (
    <View style={styles.line}>
      <View style={[styles.dot, { backgroundColor: colors.faint }]} />
      <View style={styles.text}>
        <Txt variant="meta" tone="text">
          {text}
          {estimated ? (
            <Txt variant="meta" tone="warn">
              {estimated}
            </Txt>
          ) : null}
        </Txt>
        {cite && rule.sources ? (
          <Txt variant="small" tone="muted">
            {rule.sources}
          </Txt>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  text: { flex: 1, gap: 2 },
  hairline: { height: StyleSheet.hairlineWidth },
  group: { gap: SPACE.xs, paddingVertical: SPACE.m },
  line: { flexDirection: "row", alignItems: "flex-start", gap: SPACE.s },
  dot: { width: 4, height: 4, borderRadius: RADIUS.pill, marginTop: 8 },
});
