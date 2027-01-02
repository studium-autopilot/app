import { StyleSheet, View } from "react-native";
import { Txt } from "../primitives/Text";
import { chipColours, unsureExamChip } from "../tokens/chipColours";
import { RADIUS } from "../tokens/radius";
import { useTheme } from "../tokens/useTheme";
import { LEAST_CODE } from "./codeText";
import { KindDot } from "./EventChip";
import type { MonthEntry } from "./monthLanes";

const PAD = 2;
/** What a code may shrink beyond its planned size where the letters ran wider than estimated: cut, it would lose its last one. */
const RESERVE = 0.05;

/**
 * A date where only a module's code fits (a phone's month, the semester planner), in the shape of its kind: an exam solid, a
 * deadline framed, a test on a tint; what nobody has published yet in a
 * dashed frame. A date of no module is its kind's mark, and so is one whose code has no room.
 * `code`: what it says of the code (`useCodeReader`). `name`: the title, where there is room for it.
 */
export function CodeChip({ entry, code, name }: { entry: MonthEntry; code: string | null; name?: string }) {
  const { look } = useTheme();
  const { shape, fill, mark, text } =
    entry.kind === "exam" && entry.unsure ? unsureExamChip(look) : chipColours(look, entry.kind);
  const label = name ?? code;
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
        entry.unsure && shape === "frame" ? styles.unsure : null,
        name ? styles.named : null,
      ]}
    >
      <Txt
        variant={name ? "label" : "mini"}
        fit={name ? undefined : LEAST_CODE - RESERVE}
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
  chip: { borderRadius: RADIUS.chip, borderWidth: 1, paddingHorizontal: PAD, justifyContent: "center" },
  unsure: { borderStyle: "dashed" },
  named: { paddingHorizontal: 4 },
  mark: { height: 15, alignItems: "center", justifyContent: "center" },
});
