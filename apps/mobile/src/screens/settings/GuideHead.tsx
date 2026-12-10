import { Pressable, StyleSheet, View } from "react-native";
import { Icon } from "../../ui/Icon";
import { RADIUS } from "../../ui/radius";
import { Txt } from "../../ui/Text";
import { SPACE, TAP } from "../../ui/theme";
import { useLayout } from "../../ui/useLayout";
import { useTheme } from "../../ui/useTheme";

/**
 * The head of a step of the setup guide: the way back and how far along the guide is, as a bar of one segment per step (those
 * done and the current one filled), then the step's title in the serif, the one serif of the step.
 */
export function GuideHead({ index, count, title, onBack }: { index: number; count: number; title: string | null; onBack: (() => void) | null }) {
  const { colors } = useTheme();
  const { pad } = useLayout();
  return (
    <View style={[styles.head, { paddingHorizontal: pad }]}>
      <View style={styles.line}>
        <View style={styles.back}>
          {onBack ? (
            <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel="Zurück" hitSlop={8} style={styles.backHit}>
              <Icon name="chevron.backward" size={BACK} color={colors.accentText} weight="semibold" />
            </Pressable>
          ) : null}
        </View>
        <View style={styles.segments} accessible accessibilityRole="progressbar" accessibilityLabel={`Schritt ${index} von ${count}`} accessibilityValue={{ min: 1, max: count, now: index }}>
          {Array.from({ length: count }, (_, i) => (
            <View key={i} style={[styles.segment, { backgroundColor: i < index ? colors.accentText : colors.borderStrong }]} />
          ))}
        </View>
        <View style={styles.back} />
      </View>
      {title ? (
        <View accessibilityRole="header">
          <Txt variant="title">{title}</Txt>
        </View>
      ) : null}
    </View>
  );
}

const BACK = 20;
const SEGMENT = 4;

const styles = StyleSheet.create({
  head: { gap: SPACE.m },
  line: { flexDirection: "row", alignItems: "center", gap: SPACE.s },
  back: { width: TAP, height: TAP, justifyContent: "center", marginLeft: -SPACE.m },
  backHit: { width: TAP, height: TAP, justifyContent: "center", paddingLeft: SPACE.m },
  segments: { flex: 1, flexDirection: "row", gap: SPACE.xs },
  segment: { flex: 1, height: SEGMENT, borderRadius: RADIUS.pill },
});
