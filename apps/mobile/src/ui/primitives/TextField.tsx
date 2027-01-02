import { useEffect, useRef, type ComponentRef, type Ref } from "react";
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

/** The field itself, to give it the focus. */
export type FieldRef = ComponentRef<typeof TextInput>;

export interface BareFieldProps extends Omit<TextInputProps, "style" | "placeholder"> {
  ref?: Ref<FieldRef>;
  /** Says what the field takes, in it and to a screen reader: it has no label beside it. */
  name: string;
  height: number;
  /** Something stands before the text: the field begins right at it. */
  flush?: boolean;
}

/** A text input without a frame of its own, for a surface that is the frame. */
export function BareField({ name, height, flush, ...rest }: BareFieldProps) {
  const { colors, scheme } = useTheme();
  return (
    <TextInput
      placeholder={name}
      accessibilityLabel={name}
      keyboardAppearance={scheme}
      placeholderTextColor={colors.muted}
      {...selectionColours(colors, Platform.OS)}
      maxFontSizeMultiplier={1.3}
      style={[styles.bare, flush ? styles.flush : null, { height, color: colors.text }]}
      {...rest}
    />
  );
}

const styles = StyleSheet.create({
  bare: { fontSize: TYPE.body, paddingHorizontal: 18 },
  flush: { paddingHorizontal: 0 },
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
