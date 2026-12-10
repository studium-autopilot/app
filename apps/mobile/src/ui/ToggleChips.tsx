import * as Haptics from "expo-haptics";
import { Pressable, StyleSheet, View } from "react-native";
import { Icon } from "./Icon";
import { SelectionRing } from "./SelectionRing";
import { Txt } from "./Text";
import { RADIUS, SPACE } from "./theme";
import { useTheme } from "./useTheme";

/**
 * A wrapping row of things to switch on and off (the first start's groups): `ChoiceChips`' shape, several at once, each chosen
 * one in the `selection` tone with a checkmark, in the Obsidian set in its ring too (`SelectionRing`). Where a list of rows would run past one phone screen.
 */
export function ToggleChips({ options, chosen, onToggle, label }: { options: readonly { key: string; label: string }[]; chosen: ReadonlySet<string>; onToggle: (key: string, on: boolean) => void; label?: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.wrap}>
      {label ? (
        <Txt variant="label" tone="muted">
          {label}
        </Txt>
      ) : null}
      <View style={styles.row}>
        {options.map((option) => {
          const on = chosen.has(option.key);
          return (
            <Pressable
              key={option.key}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              onPress={() => {
                void Haptics.selectionAsync();
                onToggle(option.key, !on);
              }}
              style={[styles.chip, { borderColor: on ? colors.selection : colors.borderStrong, backgroundColor: on ? colors.selection : colors.card }]}
            >
              {on ? <Icon name="checkmark" size={12} color={colors.onSelection} weight="semibold" /> : null}
              <Txt variant="meta" tone={on ? "onSelection" : "text"} style={styles.text}>
                {option.label}
              </Txt>
              {on ? <SelectionRing radius={RADIUS.control} over={FRAME} /> : null}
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
  chip: { minHeight: 36, flexDirection: "row", alignItems: "center", gap: 5, borderWidth: FRAME, borderRadius: RADIUS.control, paddingHorizontal: SPACE.m },
  text: { fontWeight: "600" },
});
