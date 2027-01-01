import { StyleSheet, View } from "react-native";
import { Txt } from "../primitives/Text";
import { textWidth } from "../text/textWidth";
import { chipColours } from "../tokens/chipColours";
import { RADIUS } from "../tokens/radius";
import { useTheme } from "../tokens/useTheme";
import { KindDot } from "./EventChip";
import type { MonthEntry } from "./monthLanes";

/** The least share of its size a code is drawn at. */
const LEAST = 0.7;
const PAD = 2;

/** Whether `code` stays readable in a chip `width` wide, at `size` points. */
export const codeFits = (code: string, width: number, size: number) =>
  textWidth(code, "semibold", size) * LEAST <= width - 2 * (PAD + 1);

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
        fit={name ? undefined : LEAST}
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
  named: { paddingHorizontal: 4 },
  mark: { height: 15, alignItems: "center", justifyContent: "center" },
});
