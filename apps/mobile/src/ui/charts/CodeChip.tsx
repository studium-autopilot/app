import { StyleSheet, useWindowDimensions, View } from "react-native";
import { textScale, Txt } from "../primitives/Text";
import { chipColours } from "../tokens/chipColours";
import { RADIUS } from "../tokens/radius";
import { TYPE } from "../tokens/theme";
import { useTheme } from "../tokens/useTheme";
import { codeIn, LEAST_CODE } from "./codeText";
import { KindDot } from "./EventChip";
import type { MonthEntry } from "./monthLanes";

const PAD = 2;
/** What a code may shrink beyond its planned size where the letters ran wider than estimated: cut, it would lose its last one. */
const RESERVE = 0.05;

/**
 * A date where only a module's code fits (a phone's month, the semester planner), in the shape of its kind: an exam solid, a
 * deadline framed, a test on a tint. A date of no module is its kind's mark, and so is a code a chip `width` wide has no room for
 * (`codeIn`). `name`: the title, where there is room for it.
 */
export function CodeChip({ entry, width, name }: { entry: MonthEntry; width: number; name?: string }) {
  const { look } = useTheme();
  const { fontScale } = useWindowDimensions();
  const { shape, fill, mark, text } = chipColours(look, entry.kind);
  const label = name ?? (entry.code ? codeIn(({ S100: "Gesch_BE_GM_1", B180: "Gesch_BE_AM_H2", E230: "INFO-4210", B290: "FRA_BE_LKW IIIa", E210: "BIOINFM1110" } as Record<string, string>)[entry.code] ?? entry.code, width, TYPE.mini * textScale("mini", fontScale)) : null);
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
  named: { paddingHorizontal: 4 },
  mark: { height: 15, alignItems: "center", justifyContent: "center" },
});
