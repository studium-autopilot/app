import { router } from "expo-router";
import { Alert, View } from "react-native";
import { shallowEqual, useActions, useSnapshotSelector } from "../../state/store";
import { Button, Footnote, SPACE, useLayout } from "../../ui";
import { deviceWord } from "../settings/deviceWord";
import { PAGES_CONSENT, RELAY_TITLE } from "../settings/relayText";
import { onlyHereText } from "./boardText";

/**
 * Under a page that no other device gets: iCloud never carries own pages (they may hold health data), only our relay does, so a
 * student whose iCloud sync is on would wait for them in vain. Nothing once the relay carries them, nor in the demo, which never
 * syncs. Where the relay is on from before pages existed, the student agrees to them here.
 */
export function BoardDevices() {
  const { pad } = useLayout();
  const actions = useActions();
  const { relay, demo } = useSnapshotSelector((s) => ({ relay: s.settings.relay, demo: s.demo }), shallowEqual);
  if (demo || (relay.on && relay.pages)) return null;
  const agree = () =>
    Alert.alert(PAGES_CONSENT.title, PAGES_CONSENT.text, [
      { text: "Abbrechen", style: "cancel" },
      { text: PAGES_CONSENT.action, onPress: () => void actions.relay.agreeToPages() },
    ]);
  return (
    <View style={{ gap: SPACE.xs }}>
      <Footnote>{onlyHereText(deviceWord())}</Footnote>
      {relay.supported ? (
        <View style={{ paddingHorizontal: pad, alignItems: "flex-start" }}>
          <Button
            label={relay.on ? PAGES_CONSENT.button : RELAY_TITLE}
            variant="quiet"
            small
            flush="leading"
            onPress={relay.on ? agree : () => router.push("/abgleich")}
          />
        </View>
      ) : null}
    </View>
  );
}
