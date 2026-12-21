import type { SFSymbol } from "expo-symbols";
import { useRef, useState, type ComponentRef } from "react";
import { Platform, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { Icon } from "../primitives/Icon";
import { Txt } from "../primitives/Text";
import { stateBeside } from "../text/textRoom";
import { ICON } from "../tokens/iconSize";
import { LINE_GAP, SPACE, TAP } from "../tokens/theme";
import { useLayout } from "../tokens/useLayout";
import { useTheme } from "../tokens/useTheme";
import { chooseInSheet, measureTrigger, MenuPopover, type MenuOption } from "./MenuPopover";
import type { TriggerRect } from "./menuPlace";

export interface MenuRowProps<K extends string> {
  title: string;
  value: K | null;
  /** Shown in the accent when nothing is chosen yet. */
  placeholder?: string;
  options: readonly MenuOption<K>[];
  onChange: (key: K) => void;
  /** A second line under the title: what the choice means. */
  detail?: string;
  /** A round symbol on the left, as the rows of Einstellungen have: the colour on its soft tint, `size` across. */
  symbol?: { name: SFSymbol; color: string; tint: string; size: number };
}

/**
 * Unified React Native `MenuRow` for Android and Web/Windows (`MenuRow.ios.tsx` uses native SwiftUI).
 * Opens an anchored pull-down dialog on Web/Windows and regular-width Android tablets, or a bottom sheet on compact Android.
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
  const { colors } = useTheme();
  const { pad, width, margin, largeText, regular } = useLayout();
  const { fontScale } = useWindowDimensions();
  const trigger = useRef<ComponentRef<typeof View>>(null);
  const buttonRef = useRef<ComponentRef<typeof View>>(null);
  const [rowWidth, setRowWidth] = useState(width - 2 * margin);
  const [anchor, setAnchor] = useState<TriggerRect | null>(null);
  const current = options.find((option) => option.key === value)?.label;
  const shown = current ?? placeholder;
  const lead = symbol ? symbol.size + SPACE.xs + SPACE.s : 0;
  const under =
    largeText || !stateBeside(title, shown, rowWidth - 2 * pad - lead - 3 * SPACE.s - ICON.chevron, fontScale);
  const usePopover = Platform.OS === "web" || regular;
  if (!usePopover && anchor !== null) setAnchor(null);

  const open = () => {
    if (!usePopover) {
      chooseInSheet(title, value, options, onChange);
      return;
    }
    measureTrigger(trigger, setAnchor);
  };

  return (
    <View
      ref={trigger}
      collapsable={false}
      style={styles.measure}
      onLayout={(e) => setRowWidth(e.nativeEvent.layout.width)}
    >
      <Pressable
        ref={buttonRef}
        style={({ pressed }) => [
          styles.row,
          { paddingHorizontal: pad },
          pressed ? { backgroundColor: colors.surface2 } : null,
        ]}
        accessibilityRole="button"
        accessibilityLabel={`${title} ${shown}`}
        aria-expanded={anchor !== null}
        aria-haspopup="dialog"
        android_ripple={{ color: colors.border }}
        onPress={open}
      >
        {symbol ? (
          <View
            style={[
              styles.disc,
              { width: symbol.size, height: symbol.size, borderRadius: symbol.size / 2, backgroundColor: symbol.tint },
            ]}
          >
            <Icon name={symbol.name} size={ICON.symbol} color={symbol.color} />
          </View>
        ) : null}
        <View style={styles.content}>
          <View style={[styles.topLine, symbol ? { minHeight: symbol.size } : null]}>
            <Txt variant="rowTitle" style={styles.title}>
              {title}
            </Txt>
            <View style={styles.trailing}>
              {under ? null : (
                <Txt tone={current ? "muted" : "accentText"} style={styles.choiceRight}>
                  {shown}
                </Txt>
              )}
              <Icon name="chevron.up.chevron.down" size={ICON.chevron} color={colors.faint} weight="semibold" />
            </View>
          </View>
          {under ? <Txt tone={current ? "muted" : "accentText"}>{shown}</Txt> : null}
          {detail ? (
            <Txt variant="meta" tone="muted">
              {detail}
            </Txt>
          ) : null}
        </View>
      </Pressable>
      {usePopover ? (
        <MenuPopover
          open={anchor !== null}
          label={title}
          anchor={anchor}
          triggerRef={buttonRef}
          options={options}
          value={value}
          onSelect={onChange}
          onClose={() => setAnchor(null)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  measure: { alignSelf: "stretch" },
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: SPACE.s,
    minHeight: TAP,
    paddingVertical: SPACE.s,
    alignSelf: "stretch",
  },
  disc: { alignItems: "center", justifyContent: "center", marginRight: SPACE.xs },
  content: { flex: 1, gap: LINE_GAP, justifyContent: "center" },
  topLine: { flexDirection: "row", alignItems: "center", gap: SPACE.s },
  title: { flexShrink: 0 },
  trailing: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: SPACE.xs },
  choiceRight: { textAlign: "right", flexShrink: 1 },
});
