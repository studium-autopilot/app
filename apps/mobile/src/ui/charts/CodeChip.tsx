import { StyleSheet, View } from "react-native";
import { Txt } from "../primitives/Text";
import { chipColours } from "../tokens/chipColours";
import { RADIUS } from "../tokens/radius";
import { useTheme } from "../tokens/useTheme";
import { KindDot } from "./EventChip";
import type { MonthEntry } from "./monthLanes";

/**
 * A date where only a module's code fits (a phone's month, the semester planner), in the shape of its kind: an exam solid, a
 * deadline framed, a test on a tint. A date of no module is its kind's mark. `name`: the title, where there is room for it.
 */
export function CodeChip({ entry, name }: { entry: MonthEntry; name?: string }) {
  const { look } = useTheme();
  const { shape, fill, mark, text } = chipColours(look, entry.kind);
  const label = name ?? entry.code;
  if (!label)
    return (
      <View style={styles.mark}>
        <KindDot kind={entry.kind} />
      </View>
    );
  return (
    <View
      style={[
        styles.chip,
        { backgroundColor: fill, borderColor: shape === "frame" ? mark : fill },
        name ? styles.named : null,
      ]}
    >
      <Txt
        variant={name ? "label" : "mini"}
        fit={name ? undefined : 0.7}
        numberOfLines={1}
        center={!name}
        style={{ color: text }}
      >
        {label}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: { borderRadius: RADIUS.chip, borderWidth: 1, paddingHorizontal: 2, justifyContent: "center" },
  named: { paddingHorizontal: 4 },
  mark: { height: 15, alignItems: "center", justifyContent: "center" },
});
