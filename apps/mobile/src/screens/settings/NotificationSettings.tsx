import { Linking, Platform } from "react-native";
import { desktopScreens } from "../../native/desktopPlatform";
import { shallowEqual, useActions, useSnapshotSelector } from "../../state/store";
import { deniedText, newDocumentsDetail, punctualDetail } from "./notificationText";
import { RowGroup, SettingRow } from "../../ui";

/**
 * Mitteilungen, one group as iOS has it: the switch that allows them, and under it which changes and news ring (feature 27). While
 * notifications aren't on, the two stay in their place, greyed with their choice kept (Philip, 18.11.: what blocks a setting
 * stands above it). Heute's line "Änderungen" shows the changes either way.
 */
export function NotificationSettings() {
  const { notifications, punctual, settings } = useSnapshotSelector(
    (s) => ({
      notifications: s.connections.notifications,
      punctual: s.connections.punctualReminders,
      settings: s.settings,
    }),
    shallowEqual,
  );
  const actions = useActions();
  // While the system hasn't answered, neither on nor off is true, so the others don't grey either.
  const off = notifications !== "on" && notifications !== "unknown";
  const desktop = desktopScreens();
  const system = desktop ? "windows" : Platform.OS === "android" ? "android" : "ios";
  return (
    <RowGroup>
      {notifications === "denied" && desktop ? (
        // The Windows app sends none yet (docs/desktop.md): no setting turns them on.
        <SettingRow symbol="bell.slash" title="Mitteilungen erlauben" detail={deniedText(system)} state="Aus" />
      ) : notifications === "denied" ? (
        // Switched off for the app in iOS or Android (or refused at Android's prompt): only the system's settings turn them on again.
        <SettingRow
          symbol="bell.slash"
          title="Mitteilungen erlauben"
          detail={deniedText(system)}
          state="Aus"
          tone="warn"
          onPress={() => void Linking.openSettings()}
        />
      ) : notifications === "unknown" ? (
        <SettingRow
          symbol="bell"
          title="Mitteilungen erlauben"
          detail="Pflichtfristen, Prüfungen, Unterlagen und Änderungen"
          state="Wird geprüft"
        />
      ) : (
        <SettingRow
          symbol="bell"
          title="Mitteilungen erlauben"
          detail="Pflichtfristen, Prüfungen, Unterlagen und Änderungen"
          active={notifications === "on"}
          toggle={{ value: notifications === "on", onChange: (on) => void actions.settings.setNotifications(on) }}
        />
      )}
      {punctual === null ? null : (
        // Android's own switch: its page while it is off, the app's page in its settings to take it back.
        <SettingRow
          symbol="clock"
          title="Pünktlich erinnern"
          detail={punctualDetail(punctual)}
          state={punctual ? "An" : "Aus"}
          active={punctual}
          onPress={() => void (punctual ? Linking.openSettings() : actions.settings.allowPunctualReminders())}
          disabled={off}
        />
      )}
      <SettingRow
        symbol="calendar.badge.exclamationmark"
        title="Ausfälle und Raumänderungen"
        detail="Auch neue Zeiten, für die nächsten 14 Tage"
        active={settings.changeNotifications.timetable}
        toggle={{
          value: settings.changeNotifications.timetable,
          onChange: (on) => void actions.settings.setChangeNotifications("timetable", on),
        }}
        disabled={off}
      />
      <SettingRow
        symbol="doc.badge.ellipsis"
        title="Änderungen in ILIAS"
        detail="Kursseiten, Texte und neue Einträge"
        active={settings.changeNotifications.ilias}
        toggle={{
          value: settings.changeNotifications.ilias,
          onChange: (on) => void actions.settings.setChangeNotifications("ilias", on),
        }}
        disabled={off}
      />
      <SettingRow
        symbol="doc.badge.plus"
        title="Neue Unterlagen"
        detail={newDocumentsDetail(desktop)}
        active={settings.changeNotifications.documents}
        toggle={{
          value: settings.changeNotifications.documents,
          onChange: (on) => void actions.settings.setChangeNotifications("documents", on),
        }}
        disabled={off}
      />
    </RowGroup>
  );
}
