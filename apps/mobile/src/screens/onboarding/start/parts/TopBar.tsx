import { Pressable, StyleSheet } from "react-native";
import { Icon, ICON, PRESSED_OPACITY, SPACE, Txt, useTheme } from "../../../../ui";
import type { Frame } from "../world/shots";
import { SIDE } from "./place";
import { Show } from "./Show";

export interface TopBarProps {
  frame: Frame;
  still: boolean;
  /** Null where there is no way back. */
  onBack: (() => void) | null;
  /** What can be done instead of the page's button. */
  other: { label: string; hint?: string; onPress: () => void } | null;
}

/** Over the page's words: the way back, and the way past the sign-in. */
export function TopBar({ frame, still, onBack, other }: TopBarProps) {
  const { colors } = useTheme();
  const top = frame.top + 2;
  return (
    <>
      <Show on={onBack !== null} still={still} style={[styles.back, { top }]}>
        <Pressable
          onPress={() => onBack?.()}
          accessibilityRole="button"
          accessibilityLabel="Zurück"
          hitSlop={8}
          style={({ pressed }) => [styles.touch, styles.square, pressed ? styles.pressed : null]}
        >
          <Icon name="chevron.left" size={ICON.bar} color={colors.text} weight="medium" />
        </Pressable>
      </Show>
      <Show on={other !== null} still={still} style={[styles.other, { top }]}>
        {other ? (
          <Pressable
            onPress={other.onPress}
            accessibilityRole="button"
            {...(other.hint ? { accessibilityHint: other.hint } : {})}
            hitSlop={8}
            style={({ pressed }) => [styles.touch, styles.word, pressed ? styles.pressed : null]}
          >
            <Txt variant="title500">{other.label}</Txt>
          </Pressable>
        ) : null}
      </Show>
    </>
  );
}

const styles = StyleSheet.create({
  back: { position: "absolute", left: SIDE - SPACE.m },
  other: { position: "absolute", right: SIDE - SPACE.s },
  touch: { height: 44, alignItems: "center", justifyContent: "center" },
  square: { width: 44 },
  word: { paddingHorizontal: SPACE.s },
  pressed: { opacity: PRESSED_OPACITY },
});
