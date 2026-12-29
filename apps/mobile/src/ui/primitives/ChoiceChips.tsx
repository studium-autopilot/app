import * as Haptics from "expo-haptics";
import { Pressable, StyleSheet, View } from "react-native";
import { Icon } from "./Icon";
import { ICON } from "../tokens/iconSize";
import { SelectionRing } from "./SelectionRing";
import { Txt } from "./Text";
import type { PageColours } from "../tokens/pageColours";
import { RADIUS, SPACE, TAP } from "../tokens/theme";
import { useTheme } from "../tokens/useTheme";

interface Choice<K extends string> {
  key: K;
  label: string;
  /** The option's own colour, as its bars and rows have it: a dot before it, and its tone once chosen. */
  colours?: PageColours;
}

/** Shared chip row for `ChoiceChips` (single choice) and `ToggleChips` (multi-toggle). */
export function ChipRow<K extends string>({
  options,
  isSelected,
  onPress,
  label,
  multi = false,
}: {
  options: readonly Choice<K>[];
  isSelected: (key: K) => boolean;
  onPress: (key: K, selected: boolean) => void;
  label?: string;
  multi?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.wrap}>
      {label ? (
        <Txt variant="label" tone="muted">
          {label}
        </Txt>
      ) : null}
      <View style={styles.row} accessibilityRole={multi ? undefined : "radiogroup"}>
        {options.map((option) => {
          const selected = isSelected(option.key);
          const own = option.colours;
          const fill = selected ? (own?.soft ?? colors.selection) : colors.card;
          return (
            <Pressable
              key={option.key}
              accessibilityRole={multi ? "checkbox" : "radio"}
              // 36 pt high in a wrapping cloud: 4 pt more above and below reach the 44 pt target.
              hitSlop={CHIP_SLOP}
              accessibilityState={multi ? { checked: selected } : { selected }}
              onPress={() => {
                void Haptics.selectionAsync();
                onPress(option.key, selected);
              }}
              style={[
                styles.chip,
                {
                  borderColor: selected ? fill : colors.borderStrong,
                  backgroundColor: fill,
                },
              ]}
            >
              {multi && selected ? (
                <Icon name="checkmark" size={ICON.chevron} color={colors.onSelection} weight="semibold" />
              ) : null}
              {own ? <View style={[styles.dot, { backgroundColor: own.mark }]} /> : null}
              <Txt
                variant="meta"
                tone={selected ? "onSelection" : "text"}
                style={[styles.text, own && selected ? { color: own.onSoft } : null]}
              >
                {option.label}
              </Txt>
              {selected ? <SelectionRing radius={RADIUS.control} over={FRAME} color={own?.text} /> : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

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
  options: readonly Choice<K>[];
  value: K | null;
  onChange: (key: K) => void;
  label?: string;
}) {
  return (
    <ChipRow options={options} isSelected={(key) => key === value} onPress={(key) => onChange(key)} label={label} />
  );
}

/** A chip's frame: the unchosen one's line, which a chosen one's ring covers. */
const FRAME = 1;
const CHIP_SLOP = { top: (TAP - 36) / 2, bottom: (TAP - 36) / 2 };

const styles = StyleSheet.create({
  wrap: { gap: SPACE.xs },
  row: { flexDirection: "row", flexWrap: "wrap", gap: SPACE.s },
  chip: {
    minHeight: 36,
    // A long label at a large text size takes a second line instead of running out of the page.
    maxWidth: "100%",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderWidth: FRAME,
    borderRadius: RADIUS.control,
    paddingHorizontal: SPACE.m,
    justifyContent: "center",
  },
  text: { flexShrink: 1, fontWeight: "600" },
  dot: { width: 8, height: 8, borderRadius: RADIUS.pill },
});
