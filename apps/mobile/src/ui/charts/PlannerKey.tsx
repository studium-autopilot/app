import { StyleSheet, View } from "react-native";
import { Txt } from "../primitives/Text";
import { EVENT_KIND_LABEL } from "../text/labels";
import { RADIUS } from "../tokens/radius";
import { SPACE } from "../tokens/theme";
import { useTheme } from "../tokens/useTheme";
import { KindDot } from "./EventChip";
import { PhaseGround } from "./PhaseGround";

const GROUNDS = [
  { kind: "examPeriod", estimated: false, name: EVENT_KIND_LABEL.examPeriod },
  { kind: "examPeriod", estimated: true, name: "Geschätzt" },
  { kind: "lectureFree", estimated: false, name: EVENT_KIND_LABEL.lectureFree },
] as const;

/** What a phone's semester sheet has no room to write into a day: its marks, and the grounds of the semester's phases. */
export function PlannerKey() {
  const { colors } = useTheme();
  return (
    <View style={styles.key}>
      {(["exam", "deadline", "uni"] as const).map((kind) => (
        <View key={kind} style={styles.entry}>
          <KindDot kind={kind} />
          <Txt variant="small" tone="muted">
            {EVENT_KIND_LABEL[kind]}
          </Txt>
        </View>
      ))}
      {GROUNDS.map(({ kind, estimated, name }) => (
        <View key={name} style={styles.entry}>
          <View style={[styles.ground, { backgroundColor: colors.card, borderColor: colors.borderStrong }]}>
            <PhaseGround phase={{ kind, label: "", estimated }} />
          </View>
          <Txt variant="small" tone="muted">
            {name}
          </Txt>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  key: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", columnGap: SPACE.m, rowGap: SPACE.xs },
  entry: { flexDirection: "row", alignItems: "center", gap: SPACE.xs },
  ground: {
    width: 18,
    height: 12,
    borderRadius: RADIUS.cell,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
  },
});
