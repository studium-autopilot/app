import { Platform, Pressable, StyleSheet, TextInput, View } from "react-native";
import { Icon } from "./Icon";
import { selectionColours } from "./selectionColours";
import { RADIUS, SPACE, TAP } from "./theme";
import { useTheme } from "./useTheme";

/**
 * A page's search field under its title (`PageHead`'s `below`), as iOS draws one: a magnifier, the text, a clear button while
 * something is typed. In the page rather than the native bar, which the pages no longer have. Opt-in `autoFocus`: a search
 * page opened from a magnifier starts with the keyboard up.
 */
export function SearchField({ value, onChange, placeholder, autoFocus }: { value: string; onChange: (text: string) => void; placeholder: string; autoFocus?: boolean }) {
  const { colors, scheme } = useTheme();
  return (
    <View style={[styles.field, { backgroundColor: colors.surface2 }]}>
      <Icon name="magnifyingglass" size={16} color={colors.muted} />
      <TextInput
        value={value}
        onChangeText={onChange}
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
        <Pressable onPress={() => onChange("")} accessibilityRole="button" accessibilityLabel="Suche leeren" hitSlop={SPACE.s} style={styles.clear}>
          <Icon name="xmark.circle.fill" size={17} color={colors.faint} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { flexDirection: "row", alignItems: "center", gap: SPACE.s - 2, minHeight: TAP, borderRadius: RADIUS.control, paddingLeft: SPACE.m - 2 },
  // 17 pt: iOS zooms into a field set smaller.
  input: { flex: 1, fontSize: 17, paddingVertical: SPACE.s },
  clear: { width: TAP, height: TAP, alignItems: "center", justifyContent: "center" },
});
