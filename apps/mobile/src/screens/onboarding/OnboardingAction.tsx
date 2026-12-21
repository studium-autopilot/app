/** Step primary/secondary action buttons and stacked-step anchor rules for OnboardingScreen. */
import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { desktopScreens } from "../../native/desktopPlatform";
import type { RelayStatus } from "../../state/relay";
import { Button, SPACE } from "../../ui";
import { welcomeOffersJoin, welcomeOffersObsidian } from "./joinText";
import type { Anchor } from "./OnboardingFrame";
import type { OnboardingStep } from "./onboardingSteps";

/** The step's button on an iPad, where it follows the step instead of spanning the phone: a clear target, not a bar. */
const REGULAR_BUTTON = 240;

export interface OnboardingActionProps {
  step: OnboardingStep;
  regular: boolean;
  fromObsidian: unknown;
  relay: RelayStatus;
  loginConnect: { onPress: () => void; disabled?: boolean; loading?: boolean };
  folder: { state: { kind: string } | null; pick: () => Promise<unknown> } | null;
  continueDisabled: boolean;
  onGo: (delta: 1 | -1) => void;
  onFinish: () => void;
  onPullObsidian: () => void;
}

export function OnboardingAction({
  step,
  regular,
  fromObsidian,
  relay,
  loginConnect,
  folder,
  continueDisabled,
  onGo,
  onFinish,
  onPullObsidian,
}: OnboardingActionProps) {
  const buttonStyle = regular ? styles.regularButton : undefined;
  if (step === "login") {
    return (
      <View style={regular ? styles.besideButtons : styles.stackedButtons}>
        <Button label="Verbinden" variant="main" wide={!regular} style={buttonStyle} {...loginConnect} />
        <Button label="Später" variant="quiet" wide={!regular} onPress={onFinish} />
      </View>
    );
  }
  if (step === "welcome" && fromObsidian === null) {
    // A third button takes a line of its own under the row: beside the two it ran out of a wide window.
    return (
      <View style={regular ? styles.welcomeButtons : styles.stackedButtons}>
        <View style={regular ? styles.besideButtons : styles.stackedButtons}>
          <Button label="Los geht’s" variant="main" wide={!regular} style={buttonStyle} onPress={() => onGo(1)} />
          {welcomeOffersObsidian(desktopScreens()) ? (
            <Button label="Von Obsidian umsteigen" variant="quiet" wide={!regular} onPress={onPullObsidian} />
          ) : null}
        </View>
        {welcomeOffersJoin(desktopScreens(), relay) ? (
          <Button
            label="Ich nutze die App schon auf einem anderen Gerät"
            variant="quiet"
            wide={!regular}
            flush={regular ? "leading" : undefined}
            onPress={() => router.push("/verbinden")}
          />
        ) : null}
      </View>
    );
  }
  if (step === "storage" && folder && folder.state?.kind !== "ready") {
    return (
      <Button
        label="Ordner wählen"
        variant="main"
        wide={!regular}
        style={buttonStyle}
        disabled={folder.state === null}
        onPress={() => void folder.pick()}
      />
    );
  }
  return (
    <Button
      label={step === "welcome" ? "Los geht’s" : "Weiter"}
      variant="main"
      wide={!regular}
      style={buttonStyle}
      disabled={continueDisabled}
      onPress={() => onGo(1)}
    />
  );
}

/**
 * Where a stacked step stands. On a phone at the bottom, over Weiter, except the Studiengang: its degrees switch lists of 2 to
 * 10 rows, and a list that grew upward would move the switch under the finger (design.md: switching never moves the control);
 * and the part step, a list as long as the subjects that combine, read from the top as the Studiengang's.
 * On an iPad, whose button follows the step, from the top; the welcome in the middle.
 */
export function anchorOf(step: OnboardingStep, regular: boolean): Anchor {
  if (regular) return step === "welcome" ? "centre" : "top";
  return step === "programme" || step === "part" ? "top" : "bottom";
}

const styles = StyleSheet.create({
  regularButton: { minWidth: REGULAR_BUTTON },
  // Side by side while they fit, the next one under where it doesn't (large text on an iPad: "Von Obsidian umsteigen" beside
  // "Los geht’s"). Across the column, so the wrap and a label's second line measure against its width, not the row's own.
  besideButtons: { alignSelf: "stretch", flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: SPACE.s },
  stackedButtons: { alignSelf: "stretch", gap: SPACE.xs },
  welcomeButtons: { gap: SPACE.xs },
});
