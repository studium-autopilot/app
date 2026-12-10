import { Pressable, StyleSheet, View } from "react-native";
import { Button } from "../../ui/Button";
import { Icon } from "../../ui/Icon";
import { Txt } from "../../ui/Text";
import { TAP } from "../../ui/theme";
import { useTheme } from "../../ui/useTheme";

/**
 * The week card's right end: the dates of the week shown (left out on an iPhone, whose day heads carry them), ‹ › to the
 * week before and after (as on the Obsidian dashboard), and "Heute" back to the current week once another one is shown.
 */
export function WeekSwitch({ range, away, onStep, onHome }: { range?: string; away: boolean; onStep: (by: -1 | 1) => void; onHome: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      {away ? <Button label="Heute" variant="quiet" small onPress={onHome} /> : null}
      {range ? (
        <Txt variant="small" tone="muted" tabular numberOfLines={1}>
          {range}
        </Txt>
      ) : null}
      <Pressable onPress={() => onStep(-1)} accessibilityRole="button" accessibilityLabel="Vorige Woche" style={styles.step}>
        <Icon name="chevron.left" size={18} color={colors.accentText} />
      </Pressable>
      <Pressable onPress={() => onStep(1)} accessibilityRole="button" accessibilityLabel="Nächste Woche" style={styles.step}>
        <Icon name="chevron.right" size={18} color={colors.accentText} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  // The chevrons keep a 44 pt square to tap but do not make the card's label line taller.
  row: { flexDirection: "row", alignItems: "center", marginVertical: -12, marginRight: -12 },
  step: { width: TAP, height: TAP, alignItems: "center", justifyContent: "center" },
});
