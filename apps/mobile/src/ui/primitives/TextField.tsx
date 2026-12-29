import { useEffect, useRef, type ComponentRef } from "react";
import { Platform, StyleSheet, TextInput, View, type TextInputProps } from "react-native";
import { selectionColours } from "../tokens/selectionColours";
import { Txt } from "./Text";
import { fieldName } from "./webField";
import { RADIUS, SPACE, TAP, TYPE } from "../tokens/theme";
import { useTheme } from "../tokens/useTheme";

export interface TextFieldProps extends Omit<TextInputProps, "style"> {
  label?: string;
  /** A problem with the value, shown under the field in `warn`. */
  problem?: string | null;
  /** What the field takes, under it in `muted`; a problem stands in its place. */
  hint?: string;
  lines?: number;
}

const FOCUS_DELAY_MS = 450;

/** A labelled text input at the body size (≥ 16 pt so iOS doesn't zoom), the border in `borderStrong`. */
export function TextField({ label, problem, hint, lines, multiline, autoFocus, ...rest }: TextFieldProps) {
  const { colors, scheme } = useTheme();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  // Focus once the sheet has slid in: focusing during the animation scrolls the label under the sheet's header.
  useEffect(() => {
    if (!autoFocus) return;
    const id = setTimeout(() => input.current?.focus(), FOCUS_DELAY_MS);
    return () => clearTimeout(id);
  }, [autoFocus]);
  const height = multiline ? Math.max(2, lines ?? 3) * 22 + 20 : undefined;
  return (
    <View style={styles.field}>
      {label ? (
        <Txt variant="label" tone="muted">
          {label}
        </Txt>
      ) : null}
      <TextInput
        ref={input}
        multiline={multiline}
        // The keyboard's window can appear after `Appearance.setColorScheme` ran, so it gets Darstellung here.
        keyboardAppearance={scheme}
        placeholderTextColor={colors.faint}
        {...selectionColours(colors, Platform.OS)}
        maxFontSizeMultiplier={2}
        {...fieldName(label, rest.accessibilityLabel)}
        style={[
          styles.input,
          {
            color: colors.text,
            backgroundColor: colors.card,
            borderColor: problem ? colors.warn : colors.borderStrong,
          },
          multiline ? { minHeight: height, textAlignVertical: "top" } : null,
          // The web takes it from the style alone.
          rest.textAlign ? { textAlign: rest.textAlign } : null,
        ]}
        {...rest}
      />
      {problem ? (
        <Txt variant="meta" tone="warn">
          {problem}
        </Txt>
      ) : hint ? (
        <Txt variant="meta" tone="muted">
          {hint}
        </Txt>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: SPACE.xs },
  input: {
    fontSize: TYPE.body,
    minHeight: TAP,
    borderWidth: 1,
    borderRadius: RADIUS.control,
    paddingHorizontal: SPACE.m,
    paddingVertical: 10,
  },
});
