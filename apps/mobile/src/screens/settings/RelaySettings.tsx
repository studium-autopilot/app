import { router } from "expo-router";
import type { ReactElement } from "react";
import { Alert } from "react-native";
import { shallowEqual, useActions, useSnapshotSelector } from "../../state/store";
import { useNow } from "../model/useNow";
import { deviceWord } from "./deviceWord";
import { RELAY_CONFIRM, RELAY_TITLE, relayDetail } from "./relayText";
import { count, SettingRow, useToast } from "../../ui";

const SHEET = "/abgleich";

/**
 * The relay's rows in Einstellungen › Unterlagen und Daten › "Deine Daten", under iCloud's (docs/sync.md › The relay's switch).
 * Not set up: one row to the sheet `/abgleich`, greyed in demo mode. Set up: the switch with its line (when it last ran and how
 * many devices, or in `warn` why it waits), then "Gerät hinzufügen" and "Deine Geräte"; removed, without its key or its lone space
 * ended, the way back instead ("Neu verbinden", "Neu einrichten"). None in a build without the relay. Rows, not one element, so
 * the group draws its hairlines between them as between its own.
 */
export function useRelayRows(): ReactElement[] {
  const { settings, demo } = useSnapshotSelector((s) => ({ settings: s.settings, demo: s.demo }), shallowEqual);
  const actions = useActions();
  const toast = useToast();
  const { today } = useNow();
  const relay = settings.relay;
  if (!relay.supported) return [];
  const detail = relayDetail(relay, demo, deviceWord(), today);
  if (!relay.on || demo) {
    return [
      <SettingRow
        key="relay"
        symbol="arrow.triangle.2.circlepath"
        title={RELAY_TITLE}
        detail={detail.text}
        tone={demo ? "muted" : "accent"}
        active={false}
        disabled={demo}
        onPress={() => router.push(SHEET)}
      />,
    ];
  }
  const off = () => {
    const confirm = relay.devices !== null && relay.devices <= 1 ? RELAY_CONFIRM.offLast : RELAY_CONFIRM.offOne;
    Alert.alert(confirm.title, confirm.text, [
      { text: "Abbrechen", style: "cancel" },
      {
        text: confirm.action,
        style: "destructive",
        onPress: () =>
          void actions.relay.turnRelayOff().then((outcome) =>
            toast({
              text:
                outcome === "deleted"
                  ? "Ausgeschaltet."
                  : "Ausgeschaltet. Unser Server erfährt es, sobald er erreichbar ist.",
            }),
          ),
      },
    ]);
  };
  const ways =
    detail.end !== null
      ? [
          <SettingRow
            key="again"
            symbol="arrow.triangle.2.circlepath"
            title={detail.end === "expired" && relay.canCreate ? "Neu einrichten" : "Neu verbinden"}
            tone="accent"
            active={false}
            onPress={() => router.push(SHEET)}
          />,
        ]
      : [
          <SettingRow
            key="add"
            symbol="plus.circle"
            title="Gerät hinzufügen"
            active={false}
            onPress={() => router.push(`${SHEET}?code=1`)}
          />,
          <SettingRow
            key="devices"
            symbol="laptopcomputer.and.iphone"
            title="Deine Geräte"
            {...(relay.devices !== null ? { state: count(relay.devices, "Gerät", "Geräte") } : {})}
            active={false}
            onPress={() => router.push(SHEET)}
          />,
        ];
  return [
    <SettingRow
      key="relay"
      symbol={detail.warn ? "exclamationmark.triangle" : "arrow.triangle.2.circlepath"}
      title={RELAY_TITLE}
      detail={detail.text}
      tone={detail.warn ? "warn" : "muted"}
      active
      toggle={{ value: true, onChange: (on) => (on ? undefined : off()) }}
    />,
    ...ways,
  ];
}
