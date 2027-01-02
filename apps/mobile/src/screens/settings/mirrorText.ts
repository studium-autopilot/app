/**
 * The words of Einstellungen › Unterlagen und Daten › Eigener Server and of its sheet: the
 * consent, all of it before the switch goes on (what goes, where, that it lies readable on the student's server, what never
 * goes, how to stop and delete), the status line, and one sentence per check result. The privacy policy says the same
 * (`docs/datenschutz.md`).
 */
import type { IsoDate } from "@studium-autopilot/core";
import type { MirrorCheck, MirrorSnapshot } from "../../state/mirror";
import { count, instant, joinParts } from "../../ui/text";

/** Where the copy would be set up, in the Windows app, which can't make one yet (`native/desktopDeps.ts`). */
export const NO_MIRROR_ON_WINDOWS = "Gibt es in der Windows-App noch nicht";

export const MIRROR_CONSENT_PARTS: readonly { label: string; text: string }[] = [
  {
    label: "Was auf deinen Server geht",
    text:
      "Jede Unterlage aus ILIAS, die die App geladen hat, bis 50 MB und ohne Videos, so wie sie auf diesem Gerät liegt, auch mit " +
      "deinen Notizen darin. Dazu eine Liste mit Ordner und Dateiname, Modul, Titel in ILIAS, ILIAS-Link, Änderungsdatum, ob sie " +
      "aus ILIAS entfernt wurde und welche Seiten in einer neuen Fassung geändert sind.",
  },
  {
    label: "Wohin",
    text:
      "Nur an die Adresse, die du hier einträgst, über HTTPS mit deinem Benutzernamen und Passwort, direkt von diesem Gerät und " +
      "nicht über unseren Server. Das Passwort bleibt im Schlüsselbund dieses Geräts.",
  },
  {
    label: "Lesbar auf deinem Server",
    text:
      "Die Dateien liegen dort unverschlüsselt, damit ein Programm auf deinem Server sie deinem KI-Assistenten geben kann. Wer " +
      "deinen Server verwaltet, kann sie lesen. Unterlagen sind oft nur für Kursteilnehmer bestimmt: Gib sie nicht weiter.",
  },
  {
    label: "Was nie hingeht",
    text: "Mails, dein Uni-Login, Cookies, die Datenbank der App, der Suchindex und Dateien, die du selbst in den Ordner gelegt hast.",
  },
  {
    label: "Aufhören",
    text: "Ausschalten hält das Kopieren an, die Kopie bleibt. „Auf dem Server löschen“ löscht dort den Ordner studium-autopilot.",
  },
];

/** One sentence per result of a check, under the password field or as a toast. */
export const CHECK_TEXT: Readonly<Record<MirrorCheck, string>> = {
  ok: "Verbindung geprüft: Schreiben, Lesen und Löschen gehen.",
  address: "Gib eine Adresse mit https:// ein, ohne Leerzeichen, ? oder #.",
  "no-password": "Gib Benutzername und Passwort ein.",
  unreachable: "Server nicht erreichbar. Prüf die Adresse, und ob eduVPN ihn gerade verdeckt.",
  login: "Der Server lehnt Benutzername oder Passwort ab.",
  full: "Auf dem Server ist kein Platz mehr.",
  server: "Der Server hat anders geantwortet als ein WebDAV-Server. Prüf die Adresse.",
  "other-device": "Dort liegt schon die Kopie eines anderen Geräts.",
};

/** Why the sheet takes nothing in demo mode: nothing leaves the device there. */
export const MIRROR_DEMO_TEXT = "Nicht im Demo-Modus.";

/** The address as a row shows it: host and path, without `https://` and the trailing slash. */
export function shownAddress(address: string): string {
  return address.replace(/^https:\/\//, "").replace(/\/$/, "");
}

/**
 * The status row: how far the copy is and when it was last complete, or why it waits (in `warn` where the student has to act;
 * an unreachable server only waits, which the line says).
 */
export function mirrorStatus(mirror: MirrorSnapshot, today: IsoDate): { text: string; warn: boolean } {
  if (mirror.paused) return { text: "Nicht im Demo-Modus", warn: false };
  const files =
    mirror.total === 0
      ? "Noch keine Unterlagen"
      : mirror.files === mirror.total
        ? count(mirror.total, "Unterlage", "Unterlagen")
        : `${mirror.files} von ${count(mirror.total, "Unterlage", "Unterlagen")}`;
  if (mirror.pushing) return { text: joinParts("Kopiert …", mirror.total ? files : null), warn: false };
  switch (mirror.problem) {
    case "unreachable":
      return { text: joinParts(files, "Server nicht erreichbar, die App versucht es wieder"), warn: false };
    case "login":
      return { text: "Der Server lehnt Benutzername oder Passwort ab", warn: true };
    case "full":
      return { text: joinParts(files, "Auf dem Server ist kein Platz mehr"), warn: true };
    case "server":
      return { text: joinParts(files, "Der Server antwortet nicht wie erwartet"), warn: true };
    case "other-device":
      return { text: "Dort liegt die Kopie eines anderen Geräts", warn: true };
    case "app":
      return { text: joinParts(files, "Letzte Übertragung fehlgeschlagen"), warn: true };
    default:
      break;
  }
  if (!mirror.on) return { text: "Aus, die Kopie auf dem Server bleibt", warn: false };
  return {
    text: joinParts(
      files,
      mirror.completeAt !== null && mirror.files === mirror.total
        ? `vollständig ${instant(mirror.completeAt, today)}`
        : null,
    ),
    warn: false,
  };
}
