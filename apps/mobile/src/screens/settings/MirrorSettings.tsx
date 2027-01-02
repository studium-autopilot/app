import { router } from "expo-router";
import { Alert } from "react-native";
import { desktopScreens } from "../../native/desktopPlatform";
import { useActions, useSnapshotSelector } from "../../state/store";
import { useNow } from "../model/useNow";
import { CHECK_TEXT, mirrorStatus, NO_MIRROR_ON_WINDOWS, shownAddress } from "./mirrorText";
import { Button, RowGroup, SettingRow, useToast } from "../../ui";

const SHEET = "/eigener-server";

/**
 * Einstellungen › Unterlagen und Daten › Eigener Server. Not set up: one row to the sheet. Set up:
 * the switch with the address, how far the copy is, "Verbindung prüfen", "Server ändern", "Dieses Gerät übernehmen" while another
 * device's copy is there, and "Auf dem Server löschen". The Windows app can't mirror yet
 * and says so in the row's place; absent in another build that can't.
 */
export function MirrorSettings() {
  const mirror = useSnapshotSelector((s) => s.mirror);
  const actions = useActions();
  const toast = useToast();
  const { today } = useNow();
  if (!mirror.available) {
    if (!desktopScreens()) return null;
    return (
      <RowGroup label="Eigener Server">
        <SettingRow
          symbol="server.rack"
          title="Auf eigenen Server kopieren"
          detail={NO_MIRROR_ON_WINDOWS}
          active={false}
        />
      </RowGroup>
    );
  }
  if (!mirror.setUp) {
    return (
      <RowGroup label="Eigener Server">
        <SettingRow
          symbol="server.rack"
          title="Auf eigenen Server kopieren"
          detail="Für deinen KI-Assistenten, etwa auf deinem VPS"
          tone="accent"
          active={false}
          onPress={() => router.push(SHEET)}
        />
      </RowGroup>
    );
  }
  const status = mirrorStatus(mirror, today);
  const remove = () =>
    Alert.alert(
      "Auf dem Server löschen?",
      "Das löscht dort den Ordner studium-autopilot mit allen Kopien und schaltet das Kopieren aus.",
      [
        { text: "Abbrechen", style: "cancel" },
        {
          text: "Löschen",
          style: "destructive",
          onPress: () =>
            void actions.mirror
              .deleteMirrorOnServer()
              .then((outcome) =>
                toast({ text: outcome === "deleted" ? "Auf dem Server gelöscht." : CHECK_TEXT[outcome] }),
              ),
        },
      ],
    );
  return (
    <>
      <RowGroup label="Eigener Server">
        <SettingRow
          symbol="server.rack"
          title="Auf eigenen Server kopieren"
          detail={mirror.address ? shownAddress(mirror.address) : undefined}
          active={mirror.on}
          toggle={{ value: mirror.on, onChange: (on) => void actions.mirror.setMirrorOn(on) }}
          disabled={mirror.paused}
        />
        <SettingRow
          symbol={status.warn ? "exclamationmark.triangle" : "arrow.up.circle"}
          title={status.text}
          tone={status.warn ? "warn" : "muted"}
          active={mirror.on}
          chevron={false}
        />
        {mirror.problem === "other-device" ? (
          <SettingRow
            symbol="arrow.triangle.swap"
            title="Dieses Gerät übernehmen"
            detail="Dieses Gerät hält die Kopie ab jetzt aktuell. Was nur das andere hatte, bleibt"
            tone="accent"
            chevron={false}
            onPress={() => void actions.mirror.takeOverMirror()}
          />
        ) : null}
        <SettingRow
          symbol="checkmark.shield"
          title="Verbindung prüfen"
          active={false}
          chevron={false}
          disabled={mirror.paused}
          onPress={() => void actions.mirror.checkMirror().then((outcome) => toast({ text: CHECK_TEXT[outcome] }))}
        />
        <SettingRow symbol="pencil" title="Server ändern" active={false} onPress={() => router.push(SHEET)} />
      </RowGroup>
      <Button label="Auf dem Server löschen" variant="quiet" destructive onPress={remove} />
    </>
  );
}
