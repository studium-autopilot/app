import type { SFSymbol } from "expo-symbols";
import { ActivityIndicator, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { Icon } from "./Icon";
import { ICON } from "../tokens/iconSize";
import { Txt } from "./Text";
import { DISABLED_OPACITY, PRESSED_OPACITY, RADIUS, SPACE, TAP } from "../tokens/theme";
import { useTheme } from "../tokens/useTheme";

export type ButtonVariant = "main" | "recommended" | "normal" | "quiet";

export interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  icon?: SFSymbol;
  disabled?: boolean;
  busy?: boolean;
  /** Compact height for buttons inside rows. */
  small?: boolean;
  wide?: boolean;
  /** A poster's button (`Poster`): a tall, fully round slab. */
  large?: boolean;
  /** Quiet button flush to a column's leading or trailing edge while keeping its touch area. */
  flush?: "leading" | "trailing";
  destructive?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

/**
 * Main (accent fill), recommended (soft accent with frame), normal (frame), quiet (text). One main or recommended per area. A
 * label wider than the room takes a second line, centred, rather than running out of its row (large text sizes on a phone).
 */
export function Button({
  label,
  onPress,
  variant = "normal",
  icon,
  disabled,
  busy,
  small,
  wide,
  large,
  flush,
  destructive,
  style,
  accessibilityLabel,
}: ButtonProps) {
  const { colors } = useTheme();
  const fill = variant === "main" ? colors.accent : variant === "recommended" ? colors.accentSoft : "transparent";
  const border =
    variant === "recommended" ? colors.accentText : variant === "normal" ? colors.borderStrong : "transparent";
  const tone = variant === "main" ? "onAccent" : destructive ? "bad" : variant === "quiet" ? "muted" : "accentText";
  const iconColour =
    variant === "main"
      ? colors.onAccent
      : destructive
        ? colors.bad
        : variant === "quiet"
          ? colors.muted
          : colors.accentText;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!(disabled || busy), busy: !!busy }}
      hitSlop={small ? 8 : 0}
      style={({ pressed }) => [
        styles.button,
        small ? styles.small : null,
        wide ? styles.wide : null,
        large ? styles.large : null,
        {
          backgroundColor: fill,
          borderColor: border,
          opacity: disabled ? DISABLED_OPACITY : pressed ? PRESSED_OPACITY : 1,
        },
        variant === "quiet" ? styles.quiet : null,
        variant === "quiet" && flush === "leading" ? styles.flushLeading : null,
        variant === "quiet" && flush === "trailing" ? styles.flushTrailing : null,
        style,
      ]}
    >
      <View style={styles.content}>
        {busy ? (
          <ActivityIndicator size="small" color={iconColour} />
        ) : icon ? (
          <Icon name={icon} size={small ? ICON.symbol : ICON.row} color={iconColour} weight="medium" />
        ) : null}
        <Txt
          variant={small ? "meta" : variant === "main" || variant === "recommended" ? "rowTitle" : "title500"}
          tone={tone}
          center
          style={[styles.label, small ? styles.smallLabel : null, large ? styles.largeLabel : null]}
        >
          {label}
        </Txt>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: TAP,
    borderRadius: RADIUS.control,
    borderWidth: 1,
    // Room above and below a label of two lines; one line stays at the minimum height.
    paddingVertical: SPACE.s,
    paddingHorizontal: SPACE.l,
    justifyContent: "center",
    alignItems: "center",
    alignSelf: "flex-start",
    // Never wider than its row, so a long label wraps; but no flexShrink: beside text that can wrap (a module's Unterlagen
    // head) the button keeps its width and the text gives way, or its label is broken first.
    maxWidth: "100%",
  },
  small: { minHeight: 32, paddingVertical: SPACE.xs, paddingHorizontal: SPACE.m },
  wide: { alignSelf: "stretch" },
  large: { minHeight: 60, borderRadius: RADIUS.pill },
  quiet: { paddingHorizontal: SPACE.s },
  flushLeading: { marginLeft: -SPACE.s },
  flushTrailing: { marginRight: -SPACE.s },
  content: { flexDirection: "row", alignItems: "center", gap: SPACE.s, flexShrink: 1 },
  label: { flexShrink: 1 },
  smallLabel: { fontWeight: "600" },
  largeLabel: { fontSize: 20, lineHeight: 25, fontWeight: "700", letterSpacing: -0.3 },
});
