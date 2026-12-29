import { Pressable, StyleSheet, View } from "react-native";
import { Button, Icon, ICON, SPACE, TAP, Txt, useTheme } from "../../ui";

/**
 * The week card's right end: the dates of the week shown (left out on an iPhone, whose day heads carry them), ‹ › to the
 * week before and after (as on the Obsidian dashboard), and "Heute" back to the current week once another one is shown.
 */
export function WeekSwitch({
  range,
  away,
  ink,
  onStep,
  onHome,
}: {
  range?: string;
  away: boolean;
  /** Their colour on a picture. */
  ink?: string;
  onStep: (by: -1 | 1) => void;
  onHome: () => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      {away ? (
        ink === undefined ? (
          <Button label="Heute" variant="quiet" small onPress={onHome} />
        ) : (
          <Pressable onPress={onHome} accessibilityRole="button" style={styles.home}>
            <Txt variant="meta" weight="semibold" style={{ color: ink }}>
              Heute
            </Txt>
          </Pressable>
        )
      ) : null}
      {range ? (
        <Txt variant="small" tone="muted" tabular numberOfLines={1} style={ink === undefined ? null : { color: ink }}>
          {range}
        </Txt>
      ) : null}
      <Pressable
        onPress={() => onStep(-1)}
        accessibilityRole="button"
        accessibilityLabel="Vorige Woche"
        style={styles.step}
      >
        <Icon name="chevron.left" size={ICON.bar} color={ink ?? colors.accentText} weight="semibold" />
      </Pressable>
      <Pressable
        onPress={() => onStep(1)}
        accessibilityRole="button"
        accessibilityLabel="Nächste Woche"
        style={styles.step}
      >
        <Icon name="chevron.right" size={ICON.bar} color={ink ?? colors.accentText} weight="semibold" />
      </Pressable>
    </View>
  );
}

/** What a 44 pt touch square reaches past its symbol on each side. */
const STEP_INSET = (TAP - ICON.bar) / 2;

const styles = StyleSheet.create({
  // The chevrons keep a 44 pt square to tap but do not make the card's label line taller; the last one's glyph ends at the edge.
  row: { flexDirection: "row", alignItems: "center", marginVertical: -STEP_INSET, marginRight: -STEP_INSET },
  home: { height: TAP, paddingHorizontal: SPACE.m, justifyContent: "center" },
  step: { width: TAP, height: TAP, alignItems: "center", justifyContent: "center" },
});
