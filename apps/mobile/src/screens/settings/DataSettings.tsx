import { router } from "expo-router";
import { desktopScreens } from "../../native/desktopPlatform";
import { useFolderPick } from "../onboarding/FolderStep";
import { folderSettingRow } from "../onboarding/folderText";
import { shallowEqual, useActions, useSnapshotSelector } from "../../state/store";
import { useNow } from "../model/useNow";
import { deviceWord } from "./deviceWord";
import { MirrorSettings } from "./MirrorSettings";
import { useRelayRows } from "./RelaySettings";
import { refreshRowText } from "./refreshLogText";
import { instant, joinParts, RowGroup, SettingRow } from "../../ui";
import { storageChoices, storageDetail } from "./storageText";
import { syncDetail } from "./syncText";

/**
 * Unterlagen und Daten: where the documents live, the two places as a choice with what each gives and costs (the one in use
 * ticked; its line says a move or why iCloud can't take the files), in the Windows app its one folder, on Android the folder the
 * student picked (`FolderSettingRow`); the switch that keeps the student's own data the same on
 * all their devices through iCloud (only in a build that can) and under it the one through our server
 * (`useRelayRows`); the copy on the student's own server;
 * the flashcards of a student who comes from the Obsidian template;
 * then how the data stays current: the central data
 * (a tap refreshes everything) and the refreshes the app ran on its own, in the Windows app the last refresh of any kind.
 */
export function DataSettings() {
  const { central, refreshRuns, refreshRunning, demo, settings } = useSnapshotSelector(
    (s) => ({
      central: s.connections.central,
      refreshRuns: s.connections.refreshRuns,
      refreshRunning: s.connections.refresh.running,
      demo: s.demo,
      settings: s.settings,
    }),
    shallowEqual,
  );
  const actions = useActions();
  const { today } = useNow();
  const device = deviceWord();
  const storage = storageDetail(settings.documentStorage, device);
  const active = settings.documentStorage.active;
  const sync = settings.sync;
  const synced = syncDetail(sync, demo, device, today);
  const centralWord =
    central.state === "current"
      ? "Aktuell"
      : central.state === "stale"
        ? "Veraltet"
        : central.state === "paused"
          ? "Pause"
          : "Fehler";
  const relayRows = useRelayRows();
  const refreshRow = refreshRowText(refreshRuns, desktopScreens());
  return (
    <>
      <RowGroup label="Speicherort der Unterlagen">
        {device === "Android" ? (
          <FolderSettingRow recheck={refreshRunning} />
        ) : device === "PC" ? (
          // The Windows app's one folder: where it is, nothing to choose.
          storageChoices(device).map((choice) => (
            <SettingRow key={choice.key} symbol="folder" title={choice.label} detail={choice.meta} active />
          ))
        ) : (
          storageChoices(device).map((choice) => (
            <SettingRow
              key={choice.key}
              symbol={choice.key === "icloud" ? "icloud" : device === "iPad" ? "ipad" : "iphone"}
              title={choice.label}
              detail={choice.key === active ? storage.text : choice.meta}
              tone={choice.key === active && storage.warn ? "warn" : "muted"}
              active={choice.key === active}
              picked={choice.key === active}
              onPress={() => {
                if (choice.key !== active) void actions.settings.setDocumentStorage(choice.key);
              }}
            />
          ))
        )}
      </RowGroup>
      <MirrorSettings />
      {sync.supported || settings.relay.supported ? (
        <RowGroup label="Deine Daten">
          {sync.supported ? (
            <SettingRow
              symbol={sync.on && sync.problem === "unavailable" ? "icloud.slash" : "arrow.triangle.2.circlepath.icloud"}
              title="Auf allen deinen Geräten"
              detail={synced.text}
              tone={synced.warn ? "warn" : "muted"}
              active={sync.on && !demo}
              toggle={{ value: sync.on && !demo, onChange: (on) => void actions.settings.setSync(on) }}
              disabled={demo}
            />
          ) : null}
          {relayRows}
        </RowGroup>
      ) : null}
      <RowGroup label="Karteikarten">
        <SettingRow
          symbol="rectangle.stack"
          title="Aus Obsidian übernehmen"
          detail="Stapel und Lernstand aus Studium Autopilot EcoBA"
          onPress={() => router.push({ pathname: "/import", params: { obsidian: "1" } })}
        />
      </RowGroup>
      <RowGroup label="Aktualisierung">
        <SettingRow
          symbol="building.columns"
          title="Zentrale Daten"
          detail={
            central.notice ??
            joinParts(
              "Termine und Lehrveranstaltungen für alle",
              central.checkedAt ? instant(central.checkedAt, today) : null,
            )
          }
          state={centralWord}
          tone={central.state === "failed" ? "warn" : "muted"}
          onPress={() => void actions.account.refresh("all")}
          chevron={false}
        />
        <SettingRow
          symbol="arrow.clockwise"
          title={refreshRow.title}
          state={refreshRow.last ? instant(refreshRow.last.startedAt, today) : "Noch nie"}
          detail={refreshRow.detail}
          active={refreshRow.last !== null}
          onPress={() => router.push("/aktualisierungen")}
        />
      </RowGroup>
    </>
  );
}

/**
 * Android's place for the documents: the folder the student picked, one row that picks it again with the setup's flow
 * (`useFolderPick`). A folder whose grant went while signed in says so in `warn` until it is picked again (`folderSettingRow`).
 */
function FolderSettingRow({ recheck }: { recheck: unknown }) {
  const folder = useFolderPick(recheck);
  if (!folder) return null;
  const row = folderSettingRow(folder.state, folder.notLocal);
  return (
    <SettingRow
      symbol="folder"
      title={row.title}
      detail={row.detail}
      tone={row.warn ? "warn" : "muted"}
      active={folder.state?.kind === "ready"}
      onPress={() => void folder.pick()}
      disabled={folder.state === null}
    />
  );
}
