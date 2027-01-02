import { useState } from "react";
import { Platform, Pressable, StyleSheet, TextInput, View } from "react-native";
import { Icon } from "./Icon";
import { ICON } from "../tokens/iconSize";
import { selectionColours } from "../tokens/selectionColours";
import { RADIUS, SPACE, TAP, TYPE } from "../tokens/theme";
import { useTheme } from "../tokens/useTheme";
import { useEscape } from "../chrome/useEscape";

/**
 * A page's search field under its title (`PageHead`'s `below`), as iOS draws one: a magnifier, the text, a clear button while
 * something is typed. In the page rather than the native bar, which the pages no longer have. Opt-in `autoFocus`: a search
 * page opened from a magnifier starts with the keyboard up. On the web it is a `search` landmark, whose keyboard focus ring
 * follows the field's rounded edge rather than the text's square box (`webChromeCss`), as a `TextField`'s does. Esc empties a
 * field being typed in and leaves the focus there; in an empty one it is the page's (`isBackKey`).
 */
export function SearchField({
  value,
  onChange,
  placeholder,
  autoFocus,
}: {
  value: string;
  onChange: (text: string) => void;
  placeholder: string;
  autoFocus?: boolean;
}) {
  const { colors, scheme } = useTheme();
  const [focused, setFocused] = useState(false);
  useEscape(() => onChange(""), focused && value !== "", true);
  return (
    // React Native's `Role` has no "search"; react-native-web writes it to the page as it is.
    <View
      {...(Platform.OS === "web" ? ({ role: "search" } as object) : null)}
      style={[styles.field, { backgroundColor: colors.surface2 }]}
    >
      <Icon name="magnifyingglass" size={ICON.row} color={colors.muted} />
      <TextInput
        value={value}
        onChangeText={onChange}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder={placeholder}
        accessibilityLabel={placeholder}
        // As `TextField`: the keyboard's window can appear after `Appearance.setColorScheme` ran.
        keyboardAppearance={scheme}
        placeholderTextColor={colors.muted}
        {...selectionColours(colors, Platform.OS)}
        returnKeyType="search"
        autoFocus={autoFocus}
        autoCorrect={false}
        autoCapitalize="none"
        maxFontSizeMultiplier={2}
        style={[styles.input, { color: colors.text }]}
      />
      {value ? (
        <Pressable
          onPress={() => onChange("")}
          accessibilityRole="button"
          accessibilityLabel="Suche leeren"
          hitSlop={SPACE.s}
          style={styles.clear}
        >
          <Icon name="xmark.circle.fill" size={ICON.row} color={colors.faint} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACE.s,
    minHeight: TAP,
    borderRadius: RADIUS.control,
    paddingLeft: SPACE.m,
  },
  // The body size: iOS zooms into a field set smaller than 16 pt.
  input: { flex: 1, fontSize: TYPE.body, paddingVertical: SPACE.s },
  clear: { width: TAP, height: TAP, alignItems: "center", justifyContent: "center" },
});
