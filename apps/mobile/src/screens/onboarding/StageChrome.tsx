import { useEffect, useState } from "react";
import { Image, Keyboard, Platform, Pressable, StyleSheet, View } from "react-native";
import { appIconRadius, Icon, ICON, SPACE, TAP, Txt, useTheme } from "../../ui";
import { OnboardingProgress } from "./OnboardingProgress";

import APP_ICON from "../../../assets/icon.png";

const MARK = 32;

/** The app's icon beside its name, on the stage. */
export function Wordmark() {
  const { colors } = useTheme();
  return (
    <View style={styles.wordmark}>
      <Image
        source={APP_ICON}
        style={{ width: MARK, height: MARK, borderRadius: appIconRadius(MARK) }}
        accessibilityIgnoresInvertColors
      />
      <Txt variant="section" style={{ color: colors.onStage }}>
        Studium Autopilot
      </Txt>
    </View>
  );
}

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

/** Whether the keyboard is up: the stage gives its room to the step then. On iOS as it starts to move, so both move at once. */
export function useKeyboardUp(): boolean {
  const [up, setUp] = useState(false);
  useEffect(() => {
    const [show, hide] =
      Platform.OS === "ios"
        ? (["keyboardWillShow", "keyboardWillHide"] as const)
        : (["keyboardDidShow", "keyboardDidHide"] as const);
    const subscriptions = [
      Keyboard.addListener(show, () => setUp(true)),
      Keyboard.addListener(hide, () => setUp(false)),
    ];
    return () => subscriptions.forEach((one) => one.remove());
  }, []);
  return up;
}

const styles = StyleSheet.create({
  wordmark: { flexDirection: "row", alignItems: "center", gap: SPACE.m },
  bar: { flexDirection: "row", alignItems: "center", minHeight: TAP },
  back: { width: TAP, height: TAP, alignItems: "flex-start", justifyContent: "center" },
});
