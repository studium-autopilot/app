/**
 * The words of Einstellungen › Notion: what connecting means, all of it before the button (what goes to Notion, what comes back,
 * what never goes, how to stop), one sentence per failure, and the line that says how far it is. The privacy policy says the same.
 */
import type { IsoDate } from "@studium-autopilot/core";
import type { ConnectFailure, NotionPartName, NotionSnapshot } from "../../state/notion";
import { count, instant, joinParts } from "../../ui/text";
import type { ConsentGroup, ConsentRow } from "./consentText";

export const NOTION_LEAD =
  "Deine Unterlagen aus ILIAS in deinem Notion, jede Datei auf einer eigenen Seite mit Platz für Notizen. Verschieb und verlink " +
  "sie dort, wie du willst.";

/** The parts, the documents first: they alone are on until the student adds more. */
export const NOTION_PARTS: readonly {
  name: NotionPartName;
  title: string;
  detail: string;
  symbol: ConsentRow["symbol"];
}[] = [
  { name: "files", title: "Unterlagen", detail: "Alle Dateien aus ILIAS, neue Versionen auch", symbol: "folder" },
  { name: "entries", title: "Kalender", detail: "Vorlesungen, Fristen und Prüfungen", symbol: "calendar" },
  { name: "tasks", title: "Aufgaben", detail: "Deine Liste, in beide Richtungen", symbol: "checklist" },
];

/** What a part's row says under its title: what it brings, and for the documents how many are there. */
export function partDetail(name: NotionPartName, detail: string, notion: NotionSnapshot): string {
  if (notion.parts[name].deleted) return "In Notion gelöscht. Einschalten legt die Datenbank neu an.";
  const { sent, linked, waiting } = notion.files;
  if (name !== "files" || !notion.connected || sent + linked + waiting === 0) return detail;
  return joinParts(
    count(sent, "Datei", "Dateien"),
    linked > 0 ? `${linked} nur als Link zu ILIAS` : null,
    waiting > 0 ? count(waiting, "wartet auf WLAN", "warten auf WLAN") : null,
  );
}

export const NOTION_CONSENT: readonly ConsentGroup[] = [
  {
    label: "Im Einzelnen",
    rows: [
      {
        symbol: "arrow.triangle.2.circlepath",
        title: "Was genau hin- und hergeht",
        detail: "Nur was du oben einschaltest",
        text: [
          "Unterlagen: die Dateien, die die App aus ILIAS geladen hat, mit Titel, Modul, Ordner, Stand und Link zu ILIAS. Sie gehen " +
            "so nach Notion, wie sie auf deinem Gerät liegen, auch mit deinen Anmerkungen. Dateien über 50 MB und solche, " +
            "die Notion nicht nimmt, stehen dort als Link zu ILIAS.",
          "Kalender: deine Lehrveranstaltungen mit Zeit, Raum, Gruppe, Link und Änderungen, deine Termine, Fristen, Anmeldungen und " +
            "Prüfungen mit Ort und Link, auch was du selbst eingetragen hast, und was du davon erledigt hast.",
          "Aufgaben: deine Liste mit Fälligkeit und Modul.",
          "Zurück in die App kommen Haken im Kalender, und Aufgaben, die du in Notion schreibst, änderst, abhakst oder löschst. Was du sonst änderst, bleibt in " +
            "Notion. Seiten, in denen du etwas geschrieben hast, löscht die App nie.",
        ],
      },
      {
        symbol: "lock",
        title: "Was nie nach Notion geht",
        detail: "Noten, Mails, Karteikarten",
        text: [
          "Noten, Mails, Karteikarten, dein Lernplan, deine Notizen in der App, deine eigenen Dateien und dein Uni-Login gehen nicht " +
            "nach Notion.",
        ],
      },
      {
        symbol: "person",
        title: "Wo es liegt",
        detail: "Bei Notion Labs, Inc. in den USA",
        text: [
          "Notion Labs, Inc. (USA) speichert alles in deinem Konto. Es ist privat, bis du es dort freigibst. Unterlagen deiner " +
            "Dozenten sind meist nur für den Kurs gedacht: Gib sie dort nicht an andere weiter.",
          "Die App schickt alles direkt an Notion. Nur die Anmeldung läuft über unseren Server, der nichts davon speichert.",
          "„Verbindung trennen“ beendet den Zugriff jederzeit. Was in deinem Notion liegt, bleibt dort, bis du es löschst.",
        ],
      },
    ],
  },
];

/** Notion's page on the plan every student gets for free. */
export const NOTION_EDUCATION_URL = "https://www.notion.com/de/help/notion-for-education";

/** For a student without that plan: what doesn't fit, and what helps. Null where everything fits. */
export function educationHint({ files, parts }: NotionSnapshot): string | null {
  if (files.tooLarge === 0 || !parts.files.on) return null;
  return `${count(files.tooLarge, "Datei ist", "Dateien sind")} zu groß für deinen Notion-Tarif. Mit deiner Uni-Adresse bekommst du den Education Plan kostenlos.`;
}

export const NOTION_FAILURE: Readonly<Record<ConnectFailure, string>> = {
  denied: "Nicht verbunden: Du hast Notion den Zugriff nicht erlaubt.",
  expired: "Die Anmeldung ist abgelaufen. Verbinde noch einmal.",
  unreachable: "Keine Verbindung. Prüf dein Internet und versuch es noch einmal.",
};

/** The way into Notion: the first database there is, one that is on before others. They lie side by side in its sidebar. */
export function notionUrl({ parts }: NotionSnapshot): string | null {
  const there = NOTION_PARTS.map(({ name }) => parts[name]).filter(({ url }) => url !== null);
  return (there.find(({ on }) => on) ?? there[0])?.url ?? null;
}

const anyPart = ({ parts }: NotionSnapshot) => Object.values(parts).some((part) => part.on);

/** What the student can do about a problem, as a row of its own. */
export interface NotionFix {
  kind: "connect" | "retry";
  title: string;
}

/** The line under "Abgleich": when both were last the same, how far a sync is, or what is wrong and what helps. */
export function notionStatus(
  notion: NotionSnapshot,
  today: IsoDate,
): { text: string; warn: boolean; fix: NotionFix | null } {
  const fine = (text: string) => ({ text, warn: false, fix: null });
  const wrong = (text: string, kind: NotionFix["kind"], title: string) => ({ text, warn: true, fix: { kind, title } });
  const last = notion.syncedAt === null ? null : `Zuletzt ${instant(notion.syncedAt, today)}`;
  if (notion.paused) return fine("Pausiert, bis du mit deinem Uni-Login angemeldet bist");
  if (!anyPart(notion)) return fine("Nichts eingeschaltet");
  if (notion.running) {
    if (notion.syncedAt !== null) return fine("Gleicht ab …");
    // Before the first full sync the count tells how long it still takes; later ones are over in seconds.
    const { progress } = notion;
    const title = NOTION_PARTS.find((part) => part.name === progress?.part)?.title;
    return fine(progress && title ? `${title}: ${progress.done} von ${progress.total}` : "Richtet ein …");
  }
  switch (notion.problem) {
    case "login":
      return wrong("Notion lässt die App nicht mehr zu", "connect", "Neu verbinden");
    case "blocked":
      return wrong(
        "Notion nimmt nichts Neues an. Prüf dort deinen Speicherplatz und deine Rechte.",
        "retry",
        "Noch einmal versuchen",
      );
    case "gone":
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
  if (!anyPart(notion)) return { text: "Aus", tone: "muted" };
  if (notion.problem !== null && notion.problem !== "unreachable" && !notion.running)
    return { text: "Problem", tone: "warn" };
  return { text: "Verbunden", tone: "muted" };
}
