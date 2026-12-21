import type { DownloadOutcome } from "../../state/documents";
import { VPN_DOWNLOAD_TEXT } from "../../runtime/eduVpn";

const TEXT: Partial<Readonly<Record<DownloadOutcome, string>>> = {
  gone: "Diese Datei gibt es in ILIAS nicht mehr.",
  "no-access": "In ILIAS hast du keinen Zugriff auf diese Datei.",
  "too-large": "Die Datei ist größer als 2 GB.",
  "not-a-file": "ILIAS liefert hier keine Datei.",
  failed: "Laden hat nicht geklappt. Versuch es noch einmal.",
  "no-login": "Melde dich mit deinem Uni-Login an, um die Datei zu laden.",
  "vpn-required": VPN_DOWNLOAD_TEXT,
};

/** Where the folder's page in ILIAS may still help; after `failed`, trying again is the answer. */
const ILIAS_HELPS: ReadonlySet<DownloadOutcome> = new Set<DownloadOutcome>([
  "gone",
  "no-access",
  "too-large",
  "not-a-file",
]);

/**
 * The toast's button: the folder's page in ILIAS, the Uni-Login sheet when the device has no login (after a restore), or
 * eduVPN's App Store page outside the university network.
 */
export type NoticeAction = "ilias" | "login" | "eduvpn" | null;

/**
 * What a tap download says when it didn't bring the file. Quiet when it worked, when another download has the file already
 * (`busy`), and for a `RefreshProblem`, which the refresh line shows; except a closed university network, which a folder's page
 * has no line for, and whose remedy is outside the app.
 */
export function downloadNotice(outcome: DownloadOutcome): { text: string; action: NoticeAction } | null {
  const text = TEXT[outcome];
  if (!text) return null;
  const action =
    outcome === "no-login"
      ? "login"
      : outcome === "vpn-required"
        ? "eduvpn"
        : ILIAS_HELPS.has(outcome)
          ? "ilias"
          : null;
  return { text, action };
}
