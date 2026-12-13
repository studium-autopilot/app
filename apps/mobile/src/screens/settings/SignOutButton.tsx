import { Alert } from "react-native";
import { useActions, useSnapshot } from "../../state/store";
import { Button } from "../../ui/Button";
import { useToast } from "../../ui/Toast";

/**
 * "Abmelden" in red ("Demo beenden" in the demo), after an alert that says what goes: the one control that signs out or ends the
 * demo, in the Uni-Login sheet and under the demo's login in Einstellungen. Signing out deletes the downloaded documents; what
 * the student put into the app's folder or edited there stays. In iCloud Drive nothing is deleted: that would take the files off
 * the student's other devices too.
 */
export function SignOutButton({ onDone }: { onDone?: () => void }) {
  const { demo, settings } = useSnapshot();
  const actions = useActions();
  const toast = useToast();
  const verb = demo ? "Demo beenden" : "Abmelden";
  // Said once it is done: a removal that fails says so instead.
  const confirmed = () => {
    onDone?.();
    actions.removeUniLogin().then(
      () => toast({ text: demo ? "Demo beendet." : "Abgemeldet." }),
      () => toast({ text: demo ? "Die Demo ließ sich nicht beenden." : "Das Abmelden hat nicht geklappt." }),
    );
  };
  return (
    <Button
      label={verb}
      variant="quiet"
      destructive
      onPress={() =>
        Alert.alert(
          `${verb}?`,
          demo
            ? "Das beendet die Demo und löscht ihre Daten und Dateien."
            : settings.documentStorage.active === "icloud"
              ? "Das löscht auf diesem Gerät deinen Uni-Login und die Termine aus ILIAS und Alma. Die Unterlagen in iCloud Drive bleiben."
              : "Das löscht auf diesem Gerät deinen Uni-Login, die Termine aus ILIAS und Alma und die geladenen Unterlagen. Dateien, die du selbst hineingelegt oder bearbeitet hast, bleiben.",
          [
            { text: "Abbrechen", style: "cancel" },
            { text: verb, style: "destructive", onPress: confirmed },
          ],
        )
      }
    />
  );
}
