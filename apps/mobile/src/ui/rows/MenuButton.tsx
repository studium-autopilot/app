import { useRef, useState, type ComponentRef } from "react";
import { Platform, Pressable, StyleSheet, View } from "react-native";
import { Icon } from "../primitives/Icon";
import { Txt } from "../primitives/Text";
import { ICON } from "../tokens/iconSize";
import { SPACE, TAP } from "../tokens/theme";
import { useLayout } from "../tokens/useLayout";
import { useTheme } from "../tokens/useTheme";
import { chooseInSheet, measureTrigger, MenuPopover, type MenuOption } from "./MenuPopover";
import type { TriggerRect } from "./menuPlace";

/**
 * Unified React Native `MenuButton` for Android and Web/Windows (`MenuButton.ios.tsx` uses native SwiftUI).
 * Opens an anchored pull-down dialog on Web/Windows and regular-width Android tablets, or a bottom sheet on compact Android.
 */
export function MenuButton<K extends string>({
  value,
  options,
  onChange,
  label,
  quiet,
}: {
  value: K;
  options: readonly MenuOption<K>[];
  onChange: (key: K) => void;
  label: string;
  quiet?: K;
}) {
  const { colors } = useTheme();
  const { regular } = useLayout();
  const trigger = useRef<ComponentRef<typeof View>>(null);
  const buttonRef = useRef<ComponentRef<typeof View>>(null);
  const [anchor, setAnchor] = useState<TriggerRect | null>(null);
  const current = options.find((option) => option.key === value)?.label ?? "";
  const hushed = quiet !== undefined && value === quiet;
  const usePopover = Platform.OS === "web" || regular;
  if (!usePopover && anchor !== null) setAnchor(null);

  const open = () => {
    if (!usePopover) {
      chooseInSheet(label, value, options, onChange);
      return;
    }
    measureTrigger(trigger, setAnchor);
  };

  return (
    <View ref={trigger} collapsable={false}>
      <Pressable
        ref={buttonRef}
        style={styles.button}
        accessibilityRole="button"
        accessibilityLabel={`${label} ${current}`.trim()}
        aria-expanded={anchor !== null}
        aria-haspopup="dialog"
        onPress={open}
      >
        {hushed ? (
          <View style={styles.hushedLine}>
            <Icon name="clock" size={ICON.chevron} color={colors.faint} />
            <Icon name="chevron.up.chevron.down" size={ICON.chevron} color={colors.faint} weight="semibold" />
          </View>
        ) : (
          <View style={styles.line}>
            <Txt variant="label" tone="accentText" numberOfLines={1}>
              {current}
            </Txt>
            <Icon name="chevron.up.chevron.down" size={ICON.chevron} color={colors.accentText} weight="semibold" />
          </View>
        )}
      </Pressable>
      {usePopover ? (
        <MenuPopover
          open={anchor !== null}
          label={label}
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
  button: { minWidth: TAP, minHeight: TAP, justifyContent: "center", alignItems: "flex-end" },
  hushedLine: { flexDirection: "row", alignItems: "center", gap: 2 },
  line: { flexDirection: "row", alignItems: "center", gap: SPACE.xs },
});
