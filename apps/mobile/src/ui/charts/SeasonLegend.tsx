import { StyleSheet, View } from "react-native";
import { examColours, type SeasonMark } from "./examSeason";
import { legendKinds, legendLabel, markLook, type LegendKind } from "./seasonMarks";
import type { LaneSizes, SeasonLane } from "./seasonLanes";
import { MarkDot } from "./SeasonLaneView";
import { Txt } from "../primitives/Text";
import { RADIUS, SPACE } from "../tokens/theme";
import { useTheme } from "../tokens/useTheme";

/** The season card's legend: what the lanes draw (`marks`, the marks drawn), each kind once, in the shape the card draws it. */
export function SeasonLegend({
  lanes,
  marks,
  sizes,
}: {
  lanes: readonly SeasonLane[];
  marks: readonly SeasonMark[];
  sizes: LaneSizes;
}) {
  const kinds = legendKinds(lanes, marks);
  if (!kinds.length) return null;
  return (
    <View style={styles.legend}>
      {kinds.map((kind) => (
        <View key={kind} style={styles.entry}>
          <Swatch kind={kind} sizes={sizes} />
          <Txt variant="small" tone="muted">
            {legendLabel(kind)}
          </Txt>
        </View>
      ))}
    </View>
  );
}

/** The legend's swatch: each kind in the shape the chart draws it. */
function Swatch({ kind, sizes }: { kind: LegendKind; sizes: LaneSizes }) {
  const theme = useTheme();
  const { colors } = theme;
  const c = examColours(theme);
  const mark = (state: "open" | "past" | "missed" | "other", interim: boolean) =>
    markLook({ state, interim }, c, colors.card, sizes.dot, sizes.ring);
  switch (kind) {
    case "window":
      return (
        <View
          style={[styles.swatchBar, { height: sizes.bar, borderRadius: sizes.bar / 2, backgroundColor: c.window }]}
        />
      );
    case "estimated":
      return (
        <View style={[styles.swatchBar, styles.swatchDashed, { height: sizes.bar + 2, borderColor: colors.faint }]} />
      );
    case "exam":
      return <MarkDot look={mark("open", false)} halo={0} />;
    case "interim":
      return <MarkDot look={mark("open", true)} halo={0} />;
    case "past":
      return <MarkDot look={mark("past", false)} halo={0} />;
    case "missed":
      return <MarkDot look={mark("missed", false)} halo={0} />;
    case "other":
      return <MarkDot look={mark("other", false)} halo={0} />;
  }
}

const styles = StyleSheet.create({
  legend: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: SPACE.m, rowGap: SPACE.xs },
  entry: { flexDirection: "row", alignItems: "center", gap: SPACE.xs },
  swatchBar: { width: 14 },
  swatchDashed: { borderWidth: 1, borderStyle: "dashed", borderRadius: RADIUS.cell },
});
