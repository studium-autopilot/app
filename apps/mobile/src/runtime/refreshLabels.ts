/**
 * German words for connection, login and refresh states (`state/connections.ts`, `app/eduVpn.ts`, `runtime/syncNote.ts`).
 */
import type { ClosedServices, LoginState, RefreshProblem } from "../state/connections";
import { count, joinParts, progressText } from "../ui/text";
import { VPN_SHORT_TEXT } from "./eduVpn";
import type { FileCount } from "./syncNote";

/** One word for the Uni-Login row in Einstellungen. */
export const LOGIN_STATE_WORD: Readonly<Record<LoginState, string>> = {
  none: "Eintragen",
  checking: "Prüfe …",
  verified: "Verbunden",
  rejected: "Fehler",
  paused: "Pause",
  interactive: "Fehler",
};

/** One sentence per refresh problem, never a raw error; `refreshProblemText` names the closed services for "vpn-required". */
const REFRESH_PROBLEM_TEXT: Readonly<Record<RefreshProblem, string>> = {
  offline: "Keine Verbindung zum Internet.",
  // The page's `VpnNotice` says what to do; the short form is for the refresh line and the refresh log.
  "vpn-required": VPN_SHORT_TEXT.both,
  "ilias-changed": "ILIAS sieht anders aus, wir kümmern uns.",
  "alma-changed": "Alma sieht anders aus, wir kümmern uns.",
  "login-rejected": "Uni-Login abgelehnt",
  "login-paused": "Uni-Login pausiert für 24 Stunden.",
  "login-interactive": "Die Uni verlangt eine Bestätigung im Browser.",
  "rate-limited": "Die Uni bremst gerade, später noch einmal.",
  server: "Die Uni antwortet gerade nicht.",
  "storage-full": "Der Speicher ist voll.",
};

/**
 * A refresh problem's sentence; a closed university network names the services the refresh found closed. `interactive`: what
 * the university wants in the browser, while the login waits for it (a second factor isn't supported yet).
 */
export function refreshProblemText(
  problem: RefreshProblem,
  closed: ClosedServices | null,
  interactive: "consent" | "mfa" | null = null,
): string {
  if (problem === "login-interactive" && interactive === "mfa") return "Der zweite Faktor wird noch nicht unterstützt.";
  return problem === "vpn-required" && closed ? VPN_SHORT_TEXT[closed] : REFRESH_PROBLEM_TEXT[problem];
}

/**
 * What a running refresh is doing, in one sentence from start to end: the downloads once their total holds (`refreshFiles`), else
 * that it looks for what is new. Its steps (feeds, Belegungen, folders) are the app's business, not the student's.
 */
export function refreshRunningText(files: FileCount | null): string {
  return files ? progressText(files.done, files.total) : "Suche nach Neuem …";
}

/** A refresh that ended well, with the files it loaded: "Aktualisiert · 12 Unterlagen geladen". */
export function refreshDoneText(downloaded: number): string {
  return joinParts("Aktualisiert", downloaded > 0 ? `${count(downloaded, "Unterlage", "Unterlagen")} geladen` : null);
}
