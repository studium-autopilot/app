import { useRef, type ComponentRef, type RefObject } from "react";
import { Modal, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { showActionSheet } from "../chrome/actionSheet";
import { useDialogFocus } from "../chrome/useDialogFocus";
import { useEscape } from "../chrome/useEscape";
import { Icon } from "../primitives/Icon";
import { Txt } from "../primitives/Text";
import { SHADOW_BLACK, withAlpha } from "../tokens/colour";
import { ICON } from "../tokens/iconSize";
import { concentric, RADIUS } from "../tokens/radius";
import { SPACE, type Theme } from "../tokens/theme";
import { useTheme } from "../tokens/useTheme";
import { MENU_INSET, menuPlace, type TriggerRect } from "./menuPlace";

export interface MenuOption<K extends string> {
  key: K;
  label: string;
}

const OPTION_RADIUS = concentric(RADIUS.card, MENU_INSET);

function popoverShadow({ colors, scheme }: Pick<Theme, "colors" | "scheme">): string {
  return scheme === "dark"
    ? `0 2px 12px ${withAlpha(SHADOW_BLACK, 0.55)}`
    : `0 2px 10px ${withAlpha(colors.text, 0.2)}`;
}

/** Compact Android phone fallback: lists the choices in the app's bottom sheet with the current option ticked. */
export function chooseInSheet<K extends string>(
  title: string,
  value: K | null,
  options: readonly MenuOption<K>[],
  onChange: (key: K) => void,
) {
  const labels = options.map((option) => (option.key === value ? `✓ ${option.label}` : option.label));
  showActionSheet({ title, options: [...labels, "Abbrechen"], cancelButtonIndex: labels.length }, (index) => {
    const option = options[index];
    if (option && option.key !== value) onChange(option.key);
  });
}

/** Measures a trigger view in window coordinates (DOM `getBoundingClientRect` on web, `measureInWindow` on native). */
export function measureTrigger(
  ref: RefObject<ComponentRef<typeof View> | null>,
  onMeasured: (rect: TriggerRect) => void,
): void {
  const node = ref.current as unknown as {
    getBoundingClientRect?: () => TriggerRect;
    measureInWindow?: (cb: (x: number, y: number, width: number, height: number) => void) => void;
  } | null;
  if (!node) return;
  if (Platform.OS === "web" && typeof node.getBoundingClientRect === "function") {
    const r = node.getBoundingClientRect();
    onMeasured({ top: r.top, bottom: r.bottom, left: r.left, right: r.right });
    return;
  }
  node.measureInWindow?.((x, y, width, height) => {
    onMeasured({ top: y, bottom: y + height, left: x, right: x + width });
  });
}

/**
 * Clean React Native anchored pull-down menu dialog used on Web/Windows and regular-width Android tablets (`MenuButton`,
 * `MenuRow`). Follows `docs/design.md`: card surface, concentric option highlight corners, soft floating shadow, Escape,
 * scrim dismiss (excluded from Tab order), accessible dialog name, and keyboard focus management.
 */
export function MenuPopover<K extends string>({
  open,
  label,
  anchor,
  triggerRef,
  options,
  value,
  onSelect,
  onClose,
}: {
  open: boolean;
  label: string;
  anchor: TriggerRect | null;
  triggerRef?: RefObject<ComponentRef<typeof View> | null>;
  options: readonly MenuOption<K>[];
  value: K | null;
  onSelect: (key: K) => void;
  onClose: () => void;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const screen = useWindowDimensions();
  const dialogRef = useRef<ComponentRef<typeof View>>(null);
  const shown = open && anchor !== null;
  useEscape(onClose, shown);
  useDialogFocus(dialogRef, { open: shown, returnFocusRef: triggerRef, arrowNavigation: true });
  if (!shown) return null;
  const place = menuPlace(anchor, screen);
  return (
    <Modal
      transparent
      visible
      animationType="none"
      statusBarTranslucent
      accessibilityLabel={label}
      onRequestClose={onClose}
    >
      <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessible={false}
          importantForAccessibility="no"
          tabIndex={-1}
        />
        <View
          ref={dialogRef}
          accessibilityViewIsModal
          style={[
            styles.card,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
              boxShadow: popoverShadow(theme),
            },
            place,
          ]}
        >
          <ScrollView bounces={false}>
            {options.map((option) => {
              const chosen = option.key === value;
              return (
                <Pressable
                  key={option.key}
                  accessibilityRole="button"
                  aria-pressed={chosen}
                  accessibilityState={{ selected: chosen }}
                  onPress={() => {
                    onClose();
                    if (option.key !== value) onSelect(option.key);
                  }}
                  style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [
                    styles.option,
                    hovered || pressed ? { backgroundColor: colors.surface2 } : null,
                  ]}
                >
                  <View style={styles.tick}>
                    {chosen ? (
                      <Icon name="checkmark" size={ICON.chevron} color={colors.text} weight="semibold" />
                    ) : null}
                  </View>
                  <Txt style={styles.optionText}>{option.label}</Txt>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  card: {
    position: "absolute",
    padding: MENU_INSET,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    overflow: "hidden",
  },
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACE.s,
    minHeight: 36,
    paddingVertical: SPACE.s,
    paddingHorizontal: SPACE.s + 2,
    borderRadius: OPTION_RADIUS,
  },
  tick: {
    width: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  optionText: {
    flexShrink: 1,
  },
});
