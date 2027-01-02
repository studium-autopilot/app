import Constants from "expo-constants";
import { router } from "expo-router";
import * as Updates from "expo-updates";
import { Linking } from "react-native";
import { useSnapshotSelector } from "../../state/store";
import { pageMadeAt } from "../../native/desktopPlatform";
import { useNow } from "../model/useNow";
import { joinParts, RowGroup, SettingRow } from "../../ui";
import { updateText } from "./updateText";

/** `docs/datenschutz.md`, published on the organisation's GitHub Pages site. */
export const PRIVACY_POLICY_URL = "https://studium-autopilot.github.io/datenschutz/";

/**
 * Über die App: the version and which update runs, then "Fehlt etwas?", then the privacy policy and the licences.
 */
export function AboutSettings() {
  const demo = useSnapshotSelector((s) => s.demo);
  const { today } = useNow();
  const fixed = pageMadeAt();
  return (
    <>
      <RowGroup>
        <SettingRow
          symbol="info.circle"
          title="Version"
          state={joinParts(Constants.expoConfig?.version ?? "–", demo ? "Demo" : null)}
          detail={updateText(
            fixed === null
              ? { enabled: Updates.isEnabled, embedded: Updates.isEmbeddedLaunch, createdAt: Updates.createdAt }
              : { enabled: true, embedded: false, createdAt: new Date(fixed) },
            today,
          )}
        />
      </RowGroup>
      <RowGroup>
        <SettingRow
          symbol="plus.bubble"
          title="Fehlt etwas?"
          detail="Ein Wunsch an den Entwickler, ohne deinen Namen"
          onPress={() => router.push({ pathname: "/wunsch", params: { kind: "feature" } })}
        />
      </RowGroup>
      <RowGroup>
        <SettingRow
          symbol="hand.raised"
          title="Datenschutz"
          detail="Was mit deinen Daten geschieht"
          onPress={() => void Linking.openURL(PRIVACY_POLICY_URL)}
        />
        <SettingRow
          symbol="doc.text"
          title="Lizenzen"
          state="MIT"
          detail="Für die App und ihre Open-Source-Teile"
          onPress={() => router.push("/lizenzen")}
        />
      </RowGroup>
    </>
  );
}
