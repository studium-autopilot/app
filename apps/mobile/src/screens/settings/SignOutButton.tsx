import { Alert } from "react-native";
import { shallowEqual, useActions, useSnapshotSelector } from "../../state/store";
import { Button, useToast } from "../../ui";
import { signOutAndSay } from "./signOutToast";

/**
 * "Abmelden" in red ("Demo beenden" in the demo), after an alert that says what goes: the one control that signs out or ends the
 * demo, in the Uni-Login sheet and under the demo's login in Einstellungen. Signing out deletes the downloaded documents; what
 * the student put into the app's folder or edited there stays. In iCloud Drive nothing is deleted: that would take the files off
 * the student's other devices too.
 */
export function SignOutButton({ onDone }: { onDone?: () => void }) {
  const { demo, settings, notion } = useSnapshotSelector(
    (s) => ({ demo: s.demo, settings: s.settings, notion: s.notion.connected }),
    shallowEqual,
  );
  const actions = useActions();
  const toast = useToast();
  const verb = demo ? "Demo beenden" : "Abmelden";
  const confirmed = () => {
    onDone?.();
    void signOutAndSay(actions.account.removeUniLogin, (text) => toast({ text }), demo);
  };
  return (
    <Button
      label={verb}
      variant="quiet"
      destructive
      onPress={() =>
        Alert.alert(
          `${verb}?`,
          (demo
            ? "Das beendet die Demo und löscht ihre Daten und Dateien."
            : settings.documentStorage.active === "icloud"
              ? "Das löscht auf diesem Gerät deinen Uni-Login und die Termine aus ILIAS und Alma. Die Unterlagen in iCloud Drive bleiben."
              : "Das löscht auf diesem Gerät deinen Uni-Login, die Termine aus ILIAS und Alma und die geladenen Unterlagen. Dateien, die du selbst hineingelegt oder bearbeitet hast, bleiben.") +
            (notion && !demo ? " Die Verbindung zu Notion endet. Was dort liegt, bleibt." : ""),
          [
            { text: "Abbrechen", style: "cancel" },
            { text: verb, style: "destructive", onPress: confirmed },
          ],
        )
      }
    />
  );
}
