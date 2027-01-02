import { useEffect } from "react";
import { Keyboard, Platform, Pressable, StyleSheet, TextInput, View } from "react-native";
import { Icon } from "./Icon";
import { ICON } from "../tokens/iconSize";
import { selectionColours } from "../tokens/selectionColours";
import { RADIUS, SPACE, TAP, TYPE } from "../tokens/theme";
import { useTheme } from "../tokens/useTheme";

/**
 * A page's search field under its title (`PageHead`'s `below`), as iOS draws one: a magnifier, the text, a clear button while
 * something is typed. In the page rather than the native bar, which the pages no longer have. Opt-in `autoFocus`: a search
 * page opened from a magnifier starts with the keyboard up. On the web it is a `search` landmark, whose keyboard focus ring
 * follows the field's rounded edge rather than the text's square box (`webChromeCss`), as a `TextField`'s does.
 */
export function SearchField({
  value,
  onChange,
  onKeyboard,
  placeholder,
  autoFocus,
}: {
  value: string;
  onChange: (text: string) => void;
  /**
   * The on-screen keyboard comes up for this field, or left it; a steady function. Never on the web, which has none: a page that
   * moves when the field loses focus takes the card away from under the mouse between press and release.
   */
  onKeyboard?: (up: boolean) => void;
  placeholder: string;
  autoFocus?: boolean;
}) {
  const { colors, scheme } = useTheme();
  const tell = Platform.OS === "web" ? undefined : onKeyboard;
  // Android's back gesture puts the keyboard away and leaves the field its focus.
  useEffect(() => {
    if (!tell) return;
    const hidden = Keyboard.addListener("keyboardDidHide", () => tell(false));
    return () => hidden.remove();
  }, [tell]);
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
        onFocus={tell && (() => tell(true))}
        onBlur={tell && (() => tell(false))}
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
