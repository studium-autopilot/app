import { Pressable, StyleSheet, View } from "react-native";
import { showActionSheet } from "../chrome/actionSheet";
import { Icon } from "../primitives/Icon";
import { ICON } from "../tokens/iconSize";
import type { MenuRowProps } from "./MenuRow";
import { Txt } from "../primitives/Text";
import { LINE_GAP, SPACE, TAP } from "../tokens/theme";
import { useLayout } from "../tokens/useLayout";

export type { MenuRowProps } from "./MenuRow";

/** The choices in the app's bottom sheet, the current one ticked; "Abbrechen" changes nothing. */
export function choose<K extends string>(title: string, value: K | null, options: readonly { key: K; label: string }[], onChange: (key: K) => void) {
  const labels = options.map((option) => (option.key === value ? `✓ ${option.label}` : option.label));
  showActionSheet({ title, options: [...labels, "Abbrechen"], cancelButtonIndex: labels.length }, (index) => {
    const option = options[index];
    if (option && option.key !== value) onChange(option.key);
  });
}

/**
 * Android's stand-in for `MenuRow` (SwiftUI's pull-down menu as a row): title, the choice under it and the detail; a tap lists the
 * choices in the app's bottom sheet. Plain until Android's own look; the round symbol as iOS draws it, on its tint.
 */
export function MenuRow<K extends string>({ title, value, placeholder = "Wählen", options, onChange, detail, symbol }: MenuRowProps<K>) {
  const { pad } = useLayout();
  const current = options.find((option) => option.key === value)?.label;
  return (
    <Pressable
      style={[styles.row, { paddingHorizontal: pad }]}
      accessibilityRole="button"
      accessibilityLabel={`${title}: ${current ?? placeholder}`}
      onPress={() => choose(title, value, options, onChange)}
    >
      {symbol ? (
        <View style={[styles.disc, { width: symbol.size, height: symbol.size, borderRadius: symbol.size / 2, backgroundColor: symbol.tint }]}>
          <Icon name={symbol.name} size={ICON.symbol} color={symbol.color} />
        </View>
      ) : null}
      <View style={styles.text}>
        <Txt variant="rowTitle">{title}</Txt>
        <Txt tone={current ? "muted" : "accentText"}>{`${current ?? placeholder} ▾`}</Txt>
        {detail ? (
          <Txt variant="meta" tone="muted">
            {detail}
          </Txt>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "flex-start", gap: SPACE.m, minHeight: TAP, paddingVertical: SPACE.s, alignSelf: "stretch" },
  disc: { marginTop: 2, alignItems: "center", justifyContent: "center" },
  text: { flex: 1, gap: LINE_GAP },
});
