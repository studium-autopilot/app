import { Host, HStack, Image, Menu, Picker, Text } from "@expo/ui/swift-ui";
import {
  contentShape,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  pickerStyle,
  shapes,
  tag,
} from "@expo/ui/swift-ui/modifiers";
import { ICON } from "../tokens/iconSize";
import { SPACE, TAP } from "../tokens/theme";
import { useTheme } from "../tokens/useTheme";

/**
 * The current choice as a small trigger of the native pull-down menu, for the end of a group label ("volle Zeit" on a week of
 * the study plan). `MenuRow` is the same as a whole row. `quiet` (opt-in): the usual choice; while it is chosen the trigger is
 * `quietSymbol` in `faint` instead of its words, so a list of groups doesn't repeat "volle Zeit" on every one (review o1 #14).
 * Its ⌃⌄ is `MenuRow`'s: the chevron's size and weight.
 */
export function MenuButton<K extends string>({
  value,
  options,
  onChange,
  label,
  quiet,
}: {
  value: K;
  options: readonly { key: K; label: string }[];
  onChange: (key: K) => void;
  label: string;
  quiet?: K;
}) {
  const { colors, scheme } = useTheme();
  const current = options.find((option) => option.key === value)?.label ?? "";
  const hushed = quiet !== undefined && value === quiet;
  return (
    <Host matchContents colorScheme={scheme} seedColor={colors.accentText}>
      <Menu
        label={
          hushed ? (
            <HStack
              spacing={2}
              modifiers={[frame({ minWidth: TAP, minHeight: TAP }), contentShape(shapes.rectangle())]}
            >
              <Image systemName="clock" size={ICON.chevron} color={colors.faint} />
              <Image systemName="chevron.up.chevron.down" size={ICON.chevron} color={colors.faint} modifiers={[MARK]} />
            </HStack>
          ) : (
            <HStack spacing={SPACE.xs} modifiers={[frame({ minHeight: TAP }), contentShape(shapes.rectangle())]}>
              <Text
                modifiers={[
                  font({ textStyle: "footnote", weight: "semibold" }),
                  foregroundStyle(colors.accentText),
                  lineLimit(1),
                ]}
              >
                {current}
              </Text>
              <Image
                systemName="chevron.up.chevron.down"
                size={ICON.chevron}
                color={colors.accentText}
                modifiers={[MARK]}
              />
            </HStack>
          )
        }
      >
        <Picker<string>
          label={label}
          selection={value}
          onSelectionChange={(key) => onChange(key as K)}
          modifiers={[pickerStyle("inline")]}
        >
          {options.map((option) => (
            <Text key={option.key} modifiers={[tag(option.key)]}>
              {option.label}
            </Text>
          ))}
        </Picker>
      </Menu>
    </Host>
  );
}

/** The ⌃⌄ semibold, as every chevron (`font` sets a symbol's weight; `size` is what the web's stand-in reads). */
const MARK = font({ size: ICON.chevron, weight: "semibold" });
