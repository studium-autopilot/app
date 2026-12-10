import * as Haptics from "expo-haptics";
import { Pressable, StyleSheet, View } from "react-native";
import { SelectionRing } from "./SelectionRing";
import { Txt } from "./Text";
import { RADIUS, SPACE } from "./theme";
import { useTheme } from "./useTheme";

/**
 * A wrapping row of choices for forms (module, status, share); the chosen one filled in the `selection` tone, without a frame:
 * a framed tint is the recommended button. The Obsidian set rings it in the accent's text tone too (`SelectionRing`), as its
 * segments: there the tone alone stood 1.6:1 on the card, and its recommended button is a far paler tint.
 */
export function ChoiceChips<K extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly { key: K; label: string }[];
  value: K | null;
  onChange: (key: K) => void;
  label?: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.wrap}>
      {label ? (
        <Txt variant="label" tone="muted">
          {label}
        </Txt>
      ) : null}
      <View style={styles.row} accessibilityRole="radiogroup">
        {options.map((option) => {
          const selected = option.key === value;
          return (
            <Pressable
              key={option.key}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => {
                void Haptics.selectionAsync();
                onChange(option.key);
              }}
              style={[styles.chip, { borderColor: selected ? colors.selection : colors.borderStrong, backgroundColor: selected ? colors.selection : colors.card }]}
            >
              <Txt variant="meta" tone={selected ? "onSelection" : "text"} style={styles.text}>
                {option.label}
              </Txt>
              {selected ? <SelectionRing radius={RADIUS.control} over={FRAME} /> : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** A chip's frame: the unchosen one's line, which a chosen one's ring covers. */
const FRAME = 1;

const styles = StyleSheet.create({
  wrap: { gap: SPACE.xs },
  row: { flexDirection: "row", flexWrap: "wrap", gap: SPACE.s },
  chip: { minHeight: 36, borderWidth: FRAME, borderRadius: RADIUS.control, paddingHorizontal: SPACE.m, justifyContent: "center" },
  text: { fontWeight: "600" },
});
