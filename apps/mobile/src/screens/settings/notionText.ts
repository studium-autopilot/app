/**
 * The words of Einstellungen › Notion: what connecting means, all of it before the button (what goes to Notion, what comes back,
 * what never goes, how to stop), one sentence per failure, and the line that says how far it is. The privacy policy says the same.
 */
import type { IsoDate } from "@studium-autopilot/core";
import type { ConnectFailure, NotionSnapshot } from "../../state/notion";
import { instant } from "../../ui/text";
import type { ConsentGroup } from "./consentText";

export const NOTION_LEAD =
  "Dein Semester als Seite in deinem Notion: Kalender, Aufgaben und Module. Jeder Termin hat dort Platz für deine Notizen.";

export const NOTION_CONSENT: readonly ConsentGroup[] = [
  {
    label: "Was abgeglichen wird",
    rows: [
      {
        symbol: "arrow.up.circle",
        title: "Nach Notion",
        detail: "Termine, Aufgaben und Module mit Status",
        text: [
          "Deine Lehrveranstaltungen mit Zeit, Raum, Gruppe, Link und Änderungen. Deine Termine, Fristen, Anmeldungen und Prüfungen mit " +
            "Ort und Link, auch die aus ILIAS und Alma und was du selbst eingetragen hast, und was du davon erledigt hast.",
          "Deine Aufgaben. Deine Module mit Kürzel, Semester, ECTS und Status, auch „bestanden“ und „nicht bestanden“.",
        ],
      },
      {
        symbol: "arrow.triangle.2.circlepath",
        title: "Zurück in die App",
        detail: "Haken und Aufgaben",
        text: [
          "Haken bei Terminen und Aufgaben, und Aufgaben, die du in Notion schreibst, änderst oder löschst. Was du sonst änderst, bleibt " +
            "in Notion. Seiten, in denen du etwas geschrieben hast, löscht die App nie.",
        ],
      },
      {
        symbol: "lock",
        title: "Nie",
        detail: "Noten, Unterlagen, Mails, Karteikarten",
        text: [
          "Noten, Unterlagen, Mails, Karteikarten, dein Lernplan, deine Notizen in der App und dein Uni-Login gehen nicht nach Notion.",
        ],
      },
    ],
  },
  {
    label: "Wo es liegt",
    rows: [
      {
        symbol: "person",
        title: "In deinem Notion-Konto",
        detail: "Bei Notion Labs, Inc. in den USA",
        text: [
          "Notion Labs, Inc. (USA) speichert die Seite in deinem Konto. Sie ist privat, bis du sie dort freigibst.",
          "Die App schickt alles direkt an Notion. Nur die Anmeldung läuft über unseren Server, der nichts davon speichert.",
        ],
      },
      {
        symbol: "xmark.circle",
        title: "Jederzeit beenden",
        detail: "Die Seite bleibt bei dir",
        text: ["„Verbindung trennen“ beendet den Zugriff. Die Seite bleibt in deinem Notion, bis du sie dort löschst."],
      },
    ],
  },
];

export const NOTION_FAILURE: Readonly<Record<ConnectFailure, string>> = {
  denied: "Nicht verbunden: Du hast Notion den Zugriff nicht erlaubt.",
  expired: "Die Anmeldung ist abgelaufen. Verbinde noch einmal.",
  unreachable: "Keine Verbindung. Prüf dein Internet und versuch es noch einmal.",
  off: "Notion ist gerade nicht verfügbar. Versuch es später noch einmal.",
  "signed-out": "Melde dich zuerst mit deinem Uni-Login an.",
};

/** What the student can do about a problem, as a row of its own. */
export interface NotionFix {
  kind: "connect" | "again" | "retry";
  title: string;
}

/** The line under "Aktuell halten": when both were last the same, how far a sync is, or what is wrong and what helps. */
export function notionStatus(
  notion: NotionSnapshot,
  today: IsoDate,
): { text: string; warn: boolean; fix: NotionFix | null } {
  const fine = (text: string) => ({ text, warn: false, fix: null });
  const wrong = (text: string, kind: NotionFix["kind"], title: string) => ({ text, warn: true, fix: { kind, title } });
  const last = notion.syncedAt === null ? null : `Zuletzt ${instant(notion.syncedAt, today)}`;
  if (notion.paused) return fine("Pausiert, bis du mit deinem Uni-Login angemeldet bist");
  if (!notion.on) return fine(last ?? "Angehalten");
  if (notion.running) {
    if (notion.syncedAt !== null) return fine("Gleicht ab …");
    // Before the first full sync the count tells how long it still takes; later ones are over in seconds.
    return fine(
      notion.progress ? `Richtet ein: ${notion.progress.done} von ${notion.progress.total}` : "Legt die Seite an …",
    );
  }
  switch (notion.problem) {
    case "login":
      return wrong("Notion lässt die App nicht mehr zu", "connect", "Neu verbinden");
    case "gone":
      return wrong("Die Seite in Notion fehlt", "again", "Seite neu anlegen");
    case "blocked":
      return wrong(
        "Notion nimmt keine neuen Seiten an. Prüf dort deinen Tarif und deine Rechte.",
        "retry",
        "Noch einmal versuchen",
      );
    case "refused":
    case "app":
      return wrong("Der letzte Abgleich ist fehlgeschlagen", "retry", "Noch einmal versuchen");
    case "unreachable":
      return fine("Notion nicht erreichbar, die App versucht es wieder");
    default:
      return fine(last ?? "Noch nicht fertig, geht beim nächsten Öffnen weiter");
  }
}

/** The topic's state in the list of Einstellungen: only what tells something at a glance. */
export function notionTopicState(notion: NotionSnapshot): { text: string; tone: "warn" | "muted" } | null {
  if (!notion.connected) return null;
  if (notion.paused) return { text: "Pausiert", tone: "muted" };
  if (!notion.on) return { text: "Angehalten", tone: "muted" };
  if (notion.problem !== null && notion.problem !== "unreachable" && !notion.running)
    return { text: "Problem", tone: "warn" };
  return { text: "Verbunden", tone: "muted" };
}
