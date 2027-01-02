import { Pressable, StyleSheet, View } from "react-native";
import { Icon, ICON, TAP, useTheme } from "../../ui";
import { OnboardingProgress } from "./OnboardingProgress";

/** The way back, its stroke on the column's edge, and how far along the student is; on the stage in its colours. */
export function StepBar({
  onBack,
  index,
  count,
  onStage,
}: {
  onBack: (() => void) | null;
  index: number;
  count: number;
  onStage: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.bar}>
      {onBack ? (
        <Pressable
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel="Zurück"
          hitSlop={4}
          style={styles.back}
        >
          <Icon
            name="chevron.backward"
            size={ICON.bar}
            color={onStage ? colors.onStage : colors.accentText}
            weight="semibold"
          />
        </Pressable>
      ) : null}
      <OnboardingProgress index={index} count={count} onStage={onStage} />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", minHeight: TAP },
  back: { width: TAP, height: TAP, alignItems: "flex-start", justifyContent: "center" },
});
