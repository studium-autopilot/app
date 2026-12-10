import { Platform, Pressable, StyleSheet, Switch, View } from "react-native";
import { Txt } from "./Text";
import { switchNames } from "./switchNames";
import { SPACE, TAP } from "./theme";
import { useTheme } from "./useTheme";

/** A switch: name, below it in muted what currently applies; the whole row toggles. Its names: `switchNames`. */
export function SwitchRow({ title, detail, value, onChange, disabled }: { title: string; detail?: string; value: boolean; onChange: (value: boolean) => void; disabled?: boolean }) {
  const { colors } = useTheme();
  const names = switchNames(Platform.OS === "web", title, detail);
  return (
    <Pressable onPress={() => onChange(!value)} disabled={disabled} accessibilityLabel={names.row} accessibilityRole="switch" accessibilityState={{ checked: value, disabled: !!disabled }} style={styles.row}>
      <View style={styles.body}>
        <Txt variant="title500">{title}</Txt>
        {detail ? (
          <Txt variant="meta" tone="muted">
            {detail}
          </Txt>
        ) : null}
      </View>
      <Switch value={value} onValueChange={onChange} disabled={disabled} accessibilityLabel={names.switch} trackColor={{ true: colors.switchOn, false: colors.border }} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: SPACE.m, minHeight: TAP, paddingVertical: 10, paddingHorizontal: SPACE.l },
  body: { flex: 1, gap: 2 },
});
