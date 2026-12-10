import { Alert, Linking, Platform } from "react-native";
import { useActions, useSnapshot } from "../../state/store";
import { Button } from "../../ui/Button";
import { desktopScreens } from "../../native/desktopPlatform";
import { eduVpnLink, VPN_SHORT_TEXT, VPN_TEXT } from "../../ui/eduVpn";
import { NoticeLine } from "../../ui/NoticeLine";
import { vpnClosed } from "./vpnClosed";

/**
 * Why ILIAS or Alma stay at their last state: the last refresh found them closed to this network (outside the university without
 * eduVPN), and the sentence names only the ones it found closed (`vpnClosed`, which also hides it once a running refresh got
 * through). A page's quiet line, as the refresh line words a problem: the sentence in warn, then "Aktualisieren" (busy while a
 * refresh runs, so the line stays put under the finger) and the App Store page of eduVPN, both quiet. Beside each other on an
 * iPad, the buttons under the sentence on a phone; the Windows app links eduVPN's Windows client instead (`eduVpnLink`). Nothing
 * while the problem is another one or there is no login.
 * `short` (the module page's Unterlagen; module page declutter, 30.11.: two sentences of instruction were the longest and most
 * coloured text of the area): the fact in one line ("ILIAS nur mit eduVPN erreichbar."), "Aktualisieren" and "Was tun?", which
 * opens the full sentence as an alert with the App Store page as its button.
 */
export function VpnNotice({ scope = "all", short = false }: { scope?: "all" | "documents"; short?: boolean }) {
  const { connections } = useSnapshot();
  const actions = useActions();
  const closed = vpnClosed(connections);
  if (!closed) return null;
  const eduVpn = eduVpnLink(desktopScreens(), Platform.OS);
  const refresh = <Button label="Aktualisieren" icon="arrow.clockwise" variant="quiet" small busy={connections.refresh.running} onPress={() => void actions.refresh(scope)} />;
  if (short) {
    const explain = () =>
      Alert.alert("eduVPN", VPN_TEXT[closed], [{ text: eduVpn.label, onPress: () => void Linking.openURL(eduVpn.url) }, { text: "OK", style: "cancel" }]);
    return (
      <NoticeLine text={VPN_SHORT_TEXT[closed]} tone="warn">
        {refresh}
        <Button label="Was tun?" icon="info.circle" variant="quiet" small onPress={explain} />
      </NoticeLine>
    );
  }
  return (
    <NoticeLine text={VPN_TEXT[closed]} tone="warn">
      {refresh}
      <Button label={eduVpn.label} icon="arrow.up.forward.app" variant="quiet" small onPress={() => void Linking.openURL(eduVpn.url)} />
    </NoticeLine>
  );
}
