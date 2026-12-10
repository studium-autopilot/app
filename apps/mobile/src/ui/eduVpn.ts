/**
 * eduVPN, which ILIAS and Alma need outside the university network since 13.11.2026 (`RefreshProblem` "vpn-required"): the words
 * the pages use and the one place the app sends the student to (`Linking.openURL`, `eduVpnLink`). The app opens no VPN itself and
 * links no other app: the App Store page installs eduVPN and, where it is installed, opens it; Android sends to its Google Play
 * page, the Windows app to eduVPN's download. Words only, so logic tests can import it.
 *
 * Each text names only the services that got no answer (`ClosedServices`). A server that hangs while the website answers reads
 * the same as the closed network, so each also tells a student already on eduVPN that the server isn't answering.
 */
import type { ClosedServices } from "../state/connections";

/**
 * The eduVPN client by SURF B.V. for iPhone and iPad ("Erfordert iOS 16.0 … Kompatibel mit iPhone, iPad", checked 21.11.2026).
 * Not id1317704208: that one is the Mac app ("Nur für Mac"), which an iPhone can't install.
 */
export const EDUVPN_APP_STORE_URL = "https://apps.apple.com/de/app/eduvpn-client/id1292557340";

export const EDUVPN_STORE_LABEL = "eduVPN im App Store";

/**
 * The Windows app's: eduVPN's own download page at its Windows client (SURF's `app.eduvpn.org`, which links the installer;
 * checked 01.12.2026). The page opens in the student's browser.
 */
export const EDUVPN_WINDOWS_URL = "https://app.eduvpn.org/#windows";

/**
 * Android's: the eduVPN client by SURF on Google Play (`nl.eduvpn.app`, the link eduVPN's own download page `app.eduvpn.org`
 * gives for Android; checked 06.12.2026). Play opens the app's page, which installs or opens it.
 */
export const EDUVPN_PLAY_URL = "https://play.google.com/store/apps/details?id=nl.eduvpn.app";

/**
 * Where a page sends the student for eduVPN, with the button's word: the App Store on iOS, Google Play on Android (`os`,
 * `Platform.OS`), the Windows client in the Windows app.
 */
export const eduVpnLink = (desktop: boolean, os = "ios"): { label: string; url: string } =>
  desktop
    ? { label: "eduVPN für Windows", url: EDUVPN_WINDOWS_URL }
    : os === "android"
      ? { label: "eduVPN bei Google Play", url: EDUVPN_PLAY_URL }
      : { label: EDUVPN_STORE_LABEL, url: EDUVPN_APP_STORE_URL };

/** Where a page explains the stale data in full (`VpnNotice`). */
export const VPN_TEXT: Readonly<Record<ClosedServices, string>> = {
  ilias:
    "ILIAS ist von außerhalb der Uni nur mit eduVPN erreichbar. Melde dich in der eduVPN-App an und aktualisiere dann. Schon verbunden? Dann antwortet ILIAS gerade nicht, versuch es später noch einmal.",
  alma: "Alma ist von außerhalb der Uni nur mit eduVPN erreichbar. Melde dich in der eduVPN-App an und aktualisiere dann. Schon verbunden? Dann antwortet Alma gerade nicht, versuch es später noch einmal.",
  both: "ILIAS und Alma sind von außerhalb der Uni nur mit eduVPN erreichbar. Melde dich in der eduVPN-App an und aktualisiere dann. Schon verbunden? Dann antworten ILIAS und Alma gerade nicht, versuch es später noch einmal.",
};

/** The short form, for the refresh line and the refresh log. */
export const VPN_SHORT_TEXT: Readonly<Record<ClosedServices, string>> = {
  ilias: "ILIAS nur mit eduVPN erreichbar.",
  alma: "Alma nur mit eduVPN erreichbar.",
  both: "ILIAS und Alma nur mit eduVPN erreichbar.",
};

/**
 * After a tap download that couldn't reach ILIAS: a toast, one sentence as every toast and read in its 4 s, the App Store as its
 * action. "ILIAS antwortet nicht" holds for a student already on eduVPN too.
 */
export const VPN_DOWNLOAD_TEXT = "ILIAS antwortet nicht: Außerhalb der Uni geht es nur mit eduVPN.";

/**
 * Under the password field when the login itself couldn't reach ILIAS. The form empties the password after every attempt, and
 * "Verbinden" (its button) waits for one, so the step asks for the password first. It ends as every hint of a server that
 * doesn't answer ("versuch es später noch einmal"), so the step before says nothing of "noch einmal". The Windows app (`desktop`)
 * names no tap.
 */
export const vpnLoginText = (desktop: boolean): string =>
  `ILIAS ist von außerhalb der Uni nur mit eduVPN erreichbar. Melde dich in der eduVPN-App an, gib dein Passwort ein und ${desktop ? "verbinde dich" : "tippe auf Verbinden"}. Schon verbunden? Dann antwortet ILIAS gerade nicht, versuch es später noch einmal.`;
