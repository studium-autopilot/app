import { Pressable, StyleSheet, View } from "react-native";
import { Icon } from "../primitives/Icon";
import { ICON } from "../tokens/iconSize";
import { choose } from "./MenuRow.android";
import { Txt } from "../primitives/Text";
import { TAP } from "../tokens/theme";
import { useTheme } from "../tokens/useTheme";

/**
 * Android's stand-in for `MenuButton` (SwiftUI's pull-down menu): the current choice as words and iOS's up-and-down chevron; a tap
 * lists the choices in the app's bottom sheet. Plain until Android's own look. While `quiet` is chosen it is `quietSymbol` in
 * `faint` instead of its words, as on iOS (a week of the study plan at full time: a faint clock).
 */
export function MenuButton<K extends string>({ value, options, onChange, label, quiet }: {
  value: K;
  options: readonly { key: K; label: string }[];
  onChange: (key: K) => void;
  label: string;
  quiet?: K;
}) {
  const { colors } = useTheme();
  const current = options.find((option) => option.key === value)?.label ?? "";
  const hushed = quiet !== undefined && value === quiet;
  return (
    <Pressable style={styles.button} accessibilityRole="button" accessibilityLabel={`${label}: ${current}`} onPress={() => choose(label, value, options, onChange)}>
      {hushed ? (
        <View style={styles.line}>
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
  );
}

const styles = StyleSheet.create({
  button: { minWidth: TAP, minHeight: TAP, justifyContent: "center", alignItems: "flex-end" },
  line: { flexDirection: "row", alignItems: "center", gap: 2 },
});
