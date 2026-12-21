import { Host, HStack, Image, Menu, Picker, Spacer, Text, VStack } from "@expo/ui/swift-ui";
import {
  background,
  contentShape,
  font,
  foregroundStyle,
  frame,
  layoutPriority,
  multilineTextAlignment,
  padding,
  pickerStyle,
  shapes,
  tag,
} from "@expo/ui/swift-ui/modifiers";
import type { SFSymbol } from "expo-symbols";
import { useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { ICON } from "../tokens/iconSize";
import { stateBeside } from "../text/textRoom";
import { LINE_GAP, SPACE, TAP } from "../tokens/theme";
import { useLayout } from "../tokens/useLayout";
import { useTheme } from "../tokens/useTheme";

export interface MenuRowProps<K extends string> {
  title: string;
  value: K | null;
  /** Shown in the accent when nothing is chosen yet. */
  placeholder?: string;
  options: readonly { key: K; label: string }[];
  onChange: (key: K) => void;
  /** A second line under the title: what the choice means. */
  detail?: string;
  /** A round symbol on the left, as the rows of Einstellungen have: the colour on its soft tint, `size` across. */
  symbol?: { name: SFSymbol; color: string; tint: string; size: number };
}

/**
 * A compact row ("Status · läuft") for one choice out of a few. The whole row is the trigger of the native pull-down menu,
 * which lists the choices with the current one ticked; a cloud of chips would read as a filter. The title has the first claim
 * on the width, so it is never cut ("Prüfungsterm…" next to "Haupttermin"); where the two don't fit on one line (large text
 * sizes, `stateBeside`), the choice moves under the title instead of wrapping into a narrow column ("WS" over "2025/26"). A
 * `detail` runs under the title and the choice.
 */
export function MenuRow<K extends string>({
  title,
  value,
  placeholder = "Wählen",
  options,
  onChange,
  detail,
  symbol,
}: MenuRowProps<K>) {
  const { colors, scheme } = useTheme();
  const { pad, width, margin, largeText } = useLayout();
  const { fontScale } = useWindowDimensions();
  // The row's width, measured; until then a card across the page.
  const [row, setRow] = useState(width - 2 * margin);
  const current = options.find((option) => option.key === value)?.label;
  const lead = symbol ? symbol.size + SPACE.xs + SPACE.s : 0;
  // Beside the title: the gaps around the spacer (at least one gap long itself) and the chevron's.
  // SwiftUI's text grows without a cap; at the accessibility sizes the choice always goes under, as in `SettingRow`.
  const under =
    largeText ||
    !stateBeside(title, current ?? placeholder, row - 2 * pad - lead - 3 * SPACE.s - CHEVRON, fontScale, Infinity);
  const name = (
    <Text
      modifiers={[font({ textStyle: "body", weight: "semibold" }), foregroundStyle(colors.text), layoutPriority(1)]}
    >
      {title}
    </Text>
  );
  // Semibold as every chevron of the app (`font` sets the symbol's weight; `size` is what the web's stand-in reads).
  const chevron = (
    <Image
      systemName="chevron.up.chevron.down"
      size={CHEVRON}
      color={colors.faint}
      modifiers={[font({ size: CHEVRON, weight: "semibold" })]}
    />
  );
  const choiceText = (
    <Text
      modifiers={[
        font({ textStyle: "body" }),
        foregroundStyle(current ? colors.muted : colors.accentText),
        multilineTextAlignment(under ? "leading" : "trailing"),
      ]}
    >
      {current ?? placeholder}
    </Text>
  );
  const choice = (
    <>
      <Spacer />
      {under ? null : choiceText}
      {chevron}
    </>
  );
  const detailText = detail ? (
    <Text modifiers={[font({ textStyle: "footnote" }), foregroundStyle(colors.muted)]}>{detail}</Text>
  ) : null;
  return (
    <View style={styles.measure} onLayout={(e) => setRow(e.nativeEvent.layout.width)}>
      <Host matchContents={{ vertical: true }} style={styles.host} colorScheme={scheme} seedColor={colors.accentText}>
        <Menu
          label={
            <HStack
              alignment={detail || under ? "top" : "center"}
              spacing={SPACE.s}
              modifiers={[
                padding({ horizontal: pad, vertical: SPACE.s }),
                frame({ minHeight: TAP }),
                contentShape(shapes.rectangle()),
              ]}
            >
              {symbol ? (
                <Image
                  systemName={symbol.name}
                  size={ICON.symbol}
                  color={symbol.color}
                  modifiers={[
                    frame({ width: symbol.size, height: symbol.size }),
                    background(symbol.tint, shapes.circle()),
                    padding({ trailing: SPACE.xs }),
                  ]}
                />
              ) : null}
              {detail || under ? (
                // The choice on the title's line (or under it) and the detail across the row under both, as Einstellungen' other
                // rows have it (review O1: the choice sat centred between the two lines).
                <VStack alignment="leading" spacing={LINE_GAP}>
                  <HStack spacing={SPACE.s} modifiers={[frame({ minHeight: symbol?.size ?? 0 })]}>
                    {name}
                    {choice}
                  </HStack>
                  {under ? choiceText : null}
                  {detailText}
                </VStack>
              ) : (
                <>
                  {name}
                  {choice}
                </>
              )}
            </HStack>
          }
        >
          <Picker<string>
            selection={value ?? undefined}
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
    </View>
  );
}

/** The chevron at the row's end. */
const CHEVRON = ICON.chevron;

const styles = StyleSheet.create({
  measure: { alignSelf: "stretch" },
  host: { alignSelf: "stretch", minHeight: TAP },
});
