import { router } from "expo-router";
import { Alert } from "react-native";
import { useActions, useSnapshot } from "../../state/store";
import { Button } from "../../ui/Button";
import { RowGroup } from "../../ui/RowGroup";
import { SheetScreen } from "../../ui/SheetScreen";
import { useToast } from "../../ui/Toast";
import { SettingRow } from "./SettingRow";
import { UniLoginForm } from "./UniLoginForm";

/** The Uni-Login sheet: who is connected with "Abmelden", or the form (with "Abmelden" while a stored login has a problem). */
export function UniLoginSheet() {
  const { connections, demo, settings } = useSnapshot();
  const actions = useActions();
  const toast = useToast();
  const login = connections.uniLogin;
  const close = () => (router.canGoBack() ? router.back() : router.replace("/"));
  const confirmed = () => {
    void actions.removeUniLogin();
    toast({ text: "Abgemeldet." });
    close();
  };
  // Signing out deletes the downloaded documents; what the student put into the app's folder or edited there stays. In iCloud
  // Drive nothing is deleted: that would take the files off the student's other devices too.
  const signOut = (
    <Button
      label="Abmelden"
      variant="quiet"
      destructive
      onPress={() =>
        Alert.alert(
          "Abmelden?",
          demo
            ? "Das beendet die Demo und löscht ihre Daten und Dateien."
            : settings.documentStorage.active === "icloud"
              ? "Das löscht auf diesem Gerät deinen Uni-Login und die Termine aus ILIAS und Alma. Die Unterlagen in iCloud Drive bleiben."
              : "Das löscht auf diesem Gerät deinen Uni-Login, die Termine aus ILIAS und Alma und die geladenen Unterlagen. Dateien, die du selbst hineingelegt oder bearbeitet hast, bleiben.",
          [
            { text: "Abbrechen", style: "cancel" },
            { text: "Abmelden", style: "destructive", onPress: confirmed },
          ],
        )
      }
    />
  );
  return (
    <SheetScreen title="Uni-Login" closeLabel={login.state === "verified" ? "Fertig" : "Abbrechen"} keyboard>
      {login.state === "verified" ? (
        <>
          <RowGroup>
            <SettingRow symbol="key" title={login.userName ?? ""} state={demo ? "Demo" : "Verbunden"} />
          </RowGroup>
          {signOut}
        </>
      ) : (
        <>
          <UniLoginForm
            onDone={() => {
              toast({ text: "Verbunden." });
              close();
            }}
          />
          {/* A rejected or paused login stays in the Keychain until it is replaced or signed out. */}
          {login.stored && login.state !== "checking" ? signOut : null}
        </>
      )}
    </SheetScreen>
  );
}
