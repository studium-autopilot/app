import { Alert, Linking, Platform } from "react-native";
import { useActions, useSnapshotSelector } from "../../state/store";
import { desktopScreens } from "../../native/desktopPlatform";
import { eduVpnLink, VPN_SHORT_TEXT, VPN_TEXT } from "../../runtime/eduVpn";
import { Button, NoticeLine } from "../../ui";
import { vpnClosed } from "./vpnClosed";

/**
 * Why ILIAS or Alma stay at their last state: the last refresh found them closed to this network (outside the university without
 * eduVPN), and the sentence names only the ones it found closed (`vpnClosed`, which hides it while a refresh runs: the pull's
 * spinner or the refresh line shows that one). A page's quiet line, as the refresh line words a problem: the sentence in warn,
 * then "Aktualisieren" and the App Store page of eduVPN, both quiet. Beside each other on an
 * iPad, the buttons under the sentence on a phone; the Windows app links eduVPN's Windows client instead (`eduVpnLink`). Nothing
 * while the problem is another one or there is no login.
 * `short` (the module page's Unterlagen; module page declutter, 30.11.: two sentences of instruction were the longest and most
 * coloured text of the area): the fact in one line ("ILIAS nur mit eduVPN erreichbar."), "Aktualisieren" and "Was tun?", which
 * opens the full sentence as an alert with the App Store page as its button.
 */
export function VpnNotice({ scope = "all", short = false }: { scope?: "all" | "documents"; short?: boolean }) {
  const closed = useSnapshotSelector((s) => vpnClosed(s.connections));
  const actions = useActions();
  if (!closed) return null;
  const eduVpn = eduVpnLink(desktopScreens(), Platform.OS);
  const refresh = (
    <Button
      label="Aktualisieren"
      icon="arrow.clockwise"
      variant="quiet"
      small
      onPress={() => void actions.account.refresh(scope)}
    />
  );
  if (short) {
    const explain = () =>
      Alert.alert("eduVPN", VPN_TEXT[closed], [
        { text: eduVpn.label, onPress: () => void Linking.openURL(eduVpn.url) },
        { text: "OK", style: "cancel" },
      ]);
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
      <Button
        label={eduVpn.label}
        icon="safari"
        variant="quiet"
        small
        onPress={() => void Linking.openURL(eduVpn.url)}
      />
    </NoticeLine>
  );
}
