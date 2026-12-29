/**
 * What linking an AI assistant means, all of it before the button (App Review 5.1.2(i): what data goes where, to whom, and how
 * it is deleted, before anything leaves the device). Short rows say what the assistant reads, what it changes, what it never gets
 * and where the data lie (Philip, 23.12.: nobody read the paragraphs); each row holds its part of the full text, which opens under
 * it (`AssistantConsent.tsx`). The text stands here once, so a row and its full words can't drift apart, and
 * `consentText.test.ts` holds the rows to every statement of the consent. A row may be shorter than its text, never sound smaller.
 *
 * It names everything the app sends (`services/connector/agentInput.ts`, `documentText.ts`); `consentFields.test.ts` holds it to
 * each field. A student who linked under an older consent is told once what it says now (`consentNotice.ts`); until then the app
 * uploads none of what was new (`agentCards`, `sawPlan`, `sawCards`, `sawPages`), except what version 7 names, which was always sent.
 */
import type { SFSymbol } from "expo-symbols";
import { DECK_DAYS, PLAN_CHANGE_DAYS } from "@studium-autopilot/connector/client";
import { AGENT_FORECAST_DAYS, AGENT_LADDER } from "@studium-autopilot/core";
import {
  ASSISTANT_CHANGE_DAYS,
  MAX_ASSISTANT_CHANGES,
  MAX_CARD_CHANGES,
  MAX_PAGE_CHANGES,
} from "../../state/assistantChanges";
import { DECK_ARRIVAL_DAYS } from "../../state/deckArrivals";
import { count } from "../../ui/text";

/**
 * The share, named as the Lernplan's settings sheet names it („Alles verstanden nach“), offering only what the sheet offers. With
 * the chapters and ticks it is what version 3 added to 1.0.0's „deinen Lernplan“.
 */
export const PLAN_SHARE =
  "wann du alles verstanden haben willst („Alles verstanden nach“: 60, 70 oder 80 % der Zeit bis zur Prüfung)";
/**
 * The documents' text (`services/connector/documentText.ts`, version 5): what of the documents goes, beyond 1.0.0's titles. The
 * cap is the pack's (`MAX_TEXT_PACK_BYTES`), named as students know sizes.
 */
export const TEXT_READS =
  "Den Text der PDF-Unterlagen aus ILIAS, die die App geladen hat, Seite für Seite mit Titel, Modul, Ordner und Änderungsdatum, " +
  "damit er darin suchen und Seiten lesen kann: die neuesten zuerst, zusammen bis 3 MB, darüber bleiben die ältesten weg.";
/** All an assistant can change, ahead of the parts that say how. Each notice says it too, and its lead claims no more. */
export const CHANGES =
  "Ändern kann er nur Haken und „Alles verstanden nach“ in deinem Lernplan, deine Kartenstapel mit ihren Karten und deine eigenen Seiten.";
/** How well the student knows a deck: the words of what it reads that 1.0.0's consent didn't have (version 2). */
export const DECK_STATS =
  "wie viele Karten neu, im Lernen, jung, gefestigt oder ausgesetzt sind, ob er pausiert ist, wie oft du in den letzten 7 und 30 " +
  "Tagen Karten gelernt und wie oft davon gewusst hast, wie viel du behältst, wie viele Karten dir schwerfallen und wann du zuletzt " +
  "damit gelernt hast";

/** What the snapshot says of the cards as a whole besides what is due (version 8). */
export const CARD_DAYS = `wie viele Tage in Folge du gelernt hast und wie viele Karten an jedem der nächsten ${AGENT_FORECAST_DAYS} Tage fällig werden`;
/** The cards themselves (`services/connector/cardPack.ts`, version 8); the cap is the pack's (`MAX_CARD_PACK_BYTES`). */
export const CARD_READS =
  "Den Text aller deiner Karten mit Kapitel und Kartenart, damit er sie lesen, darin suchen und sie verbessern kann. Zu jeder Karte, " +
  "wie gut sie sitzt: ob sie neu, im Lernen, fällig, ausgesetzt oder zurückgestellt ist, ob sie dir schwerfällt, wann sie zuerst und " +
  "zuletzt dran war und wann sie wieder dran ist, wie oft du sie gelernt und wie oft vergessen hast, deine letzte Antwort und die " +
  "Werte, aus denen die App den nächsten Termin berechnet. Zusammen bis 1 MB, komprimiert mehrere tausend Karten; darüber bleiben ganze Stapel weg, " +
  "eher pausierte und solche, mit denen du lange nicht gelernt hast, oder ein sehr großer.";

/** The student's own pages (`agentBoards`, version 9). What a page holds is the student's to say, so its most private case is named. */
export const PAGE_READS =
  "Deine eigenen Seiten mit ihrem Aufbau und allem, was du dort einträgst und abhakst, auch deinen Texten dort und Angaben zu deiner " +
  "Gesundheit wie deinem Gewicht, wenn du welche festhältst. Dazu die Zahlen, die die App daraus berechnet, und wie viele Einträge " +
  `es sind; die Einträge selbst höchstens bis zu den letzten ${AGENT_LADDER[0]?.entries ?? 0}.`;

export const SENDS =
  "Kartenstapel für Karteikarten. Beim Senden liest der Server einen Stapel unverschlüsselt, um ihn zu prüfen, und bewahrt ihn dann " +
  `verschlüsselt auf, bis die App ihn abholt, höchstens ${count(DECK_DAYS, "Tag", "Tage")}. Die App legt ihn von selbst als neuen Stapel an, ` +
  "aber nur von Verbindungen, die du bestätigt hast; deine anderen Stapel ändern sich dadurch nicht. Unter Karteikarten zeigt sie dir " +
  `${count(DECK_ARRIVAL_DAYS, "Tag", "Tage")} lang, welcher Stapel neu ist, mit „Rückgängig“, das ihn wieder löscht. „Trennen“ bei der Verbindung, ` +
  "die ihn geschickt hat, löscht einen Stapel, der noch wartet, sofort; angelegte bleiben.";
export const PLAN =
  "Kapitel und Unterkapitel als verstanden abhaken oder Haken entfernen und „Alles verstanden nach“ auf 60, 70 oder 80 % der " +
  "Zeit bis zur Prüfung stellen. Beim Senden liest der Server die Änderung und deinen Lernplan unverschlüsselt, um sie zu prüfen, " +
  `und bewahrt sie dann verschlüsselt auf, bis die App sie abholt, höchstens ${count(PLAN_CHANGE_DAYS, "Tag", "Tage")}. Die App ` +
  "übernimmt sie von selbst, aber nur von Verbindungen, die du bestätigt hast, und zeigt dir auf Heute und im Lernplan, was sich " +
  `geändert hat, mit „Rückgängig“, höchstens ${count(ASSISTANT_CHANGE_DAYS, "Tag", "Tage")} lang und nur für die ${MAX_ASSISTANT_CHANGES} neuesten ` +
  "Änderungen. Was du selbst änderst, nachdem er sie geschickt hat, bleibt. „Trennen“ bei der Verbindung, " +
  "die sie geschickt hat, löscht ihre wartenden Änderungen sofort; übernommene bleiben, „Rückgängig“ geht weiter. Sonst ändert er " +
  "an deinem Lernplan nichts.";
/** Changes to single cards and to a deck's name and module (version 8, `services/cardChanges.ts`). */
export const EDITS =
  "Karten in deinen Stapeln hinzufügen, umschreiben und löschen und einen Stapel umbenennen oder einem anderen Modul zuordnen. " +
  "Beim Senden liest der Server die Änderung und deine Karten unverschlüsselt, um sie zu prüfen, und bewahrt sie dann verschlüsselt " +
  `auf, bis die App sie abholt, höchstens ${count(PLAN_CHANGE_DAYS, "Tag", "Tage")}. Die App übernimmt sie von selbst, aber nur von ` +
  "Verbindungen, die du bestätigt hast, und zeigt dir unter Karteikarten, auf Heute und im Lernplan, was sich geändert hat, mit " +
  `„Rückgängig“, höchstens ${count(ASSISTANT_CHANGE_DAYS, "Tag", "Tage")} lang und nur für die ${MAX_CARD_CHANGES} neuesten Änderungen ` +
  "an Karten. Eine umgeschriebene Karte behält ihren Lernstand, außer ihre Art oder ihre Lücken ändern sich, dann beginnt sie neu. " +
  "Was du selbst änderst, nachdem er die Änderung geschickt hat, bleibt, und eine neue Karte, mit der du schon gelernt hast, bleibt auch bei „Rückgängig“. „Trennen“ bei der Verbindung, die sie " +
  "geschickt hat, löscht ihre wartenden Änderungen sofort; übernommene bleiben, „Rückgängig“ geht weiter.";
export const DELETES =
  "Ganze Kartenstapel mit ihren Karten; dafür sieht er zu jedem Stapel eine Kennung. Beim Senden liest der Server, welche Stapel " +
  "weg sollen, und deine Stapel unverschlüsselt, um es zu prüfen, und bewahrt es dann verschlüsselt auf, bis die App es abholt, " +
  `höchstens ${count(PLAN_CHANGE_DAYS, "Tag", "Tage")}. Die App löscht die Stapel von selbst, aber nur von Verbindungen, die du ` +
  `bestätigt hast, und zeigt dir ${count(ASSISTANT_CHANGE_DAYS, "Tag", "Tage")} lang unter Karteikarten, auf Heute und im Lernplan, ` +
  "welche Stapel weg sind, mit „Rückgängig“, das sie mit ihren Karten zurückholt. Dein Lernstand bleibt dabei erhalten. „Trennen“ " +
  "bei der Verbindung, die es geschickt hat, löscht, was noch wartet, sofort.";
/** The student's own pages (version 9, `services/boardChanges.ts`). */
export const PAGES =
  "Eigene Seiten vorschlagen, eine Seite, die du hinzugefügt hast, umgestalten und dort Einträge ergänzen. Eine neue Seite kommt " +
  "nur als Vorschlag, den du hinzufügst oder ablehnst, und löschen kann er keine. Beim Senden liest der Server die Änderung und deine " +
  "Seiten unverschlüsselt, um sie zu prüfen, und bewahrt sie dann verschlüsselt auf, bis die App sie abholt, höchstens " +
  `${count(PLAN_CHANGE_DAYS, "Tag", "Tage")}. Die App übernimmt sie von selbst, aber nur von Verbindungen, die du bestätigt hast, und ` +
  "zeigt dir auf Heute, im Lernplan und auf der Seite, was sich geändert hat, mit „Rückgängig“, höchstens " +
  `${count(ASSISTANT_CHANGE_DAYS, "Tag", "Tage")} lang und nur für die ${MAX_PAGE_CHANGES} neuesten Änderungen an Seiten. Was du ` +
  "eingetragen hast, bleibt gespeichert, auch wenn eine geänderte Seite es nicht mehr zeigt. „Trennen“ bei der Verbindung, die sie " +
  "geschickt hat, löscht ihre wartenden Änderungen sofort; übernommene bleiben, „Rückgängig“ geht weiter.";
/** What stays on the device, in the two parts its rows name; the notices say it in one sentence. */
export const NO_ACCOUNT = "Dein Uni-Login, deine Mails, deine Notizen zu Terminen";
export const NO_FILES =
  "Dateien deiner Unterlagen selbst mit ihren Bildern, Dateien, die du selbst in den Ordner gelegt hast";

export interface ConsentRow {
  symbol: SFSymbol;
  title: string;
  /** What the title leaves out, in few words. */
  detail: string;
  /** The consent's full words on it, a paragraph each. */
  text: readonly string[];
}

export interface ConsentGroup {
  label: string;
  rows: readonly ConsentRow[];
}

/** Above the rows: the answer in short, so that what the assistant never gets is read before the fold. */
export const CONSENT_LEAD =
  "Dein Assistent liest dein Studium, deine Karteikarten, den Text deiner PDFs und deine eigenen Seiten. Er kann Haken im Lernplan " +
  "ändern, Karten und Stapel anlegen, ändern und löschen und eigene Seiten vorschlagen und ändern. " +
  "Uni-Login, Mails und Notizen zu Terminen bekommt er nie.";

export const CONSENT_GROUPS: readonly ConsentGroup[] = [
  {
    label: "Was er liest",
    rows: [
      {
        symbol: "graduationcap",
        title: "Module, Noten, Fortschritt",
        detail: "Status, ECTS, Zielnote, Versuche, geplante Semester, Studiengang, Fachsemester",
        text: [
          "Deinen Studiengang mit der gewählten Variante und dein Fachsemester. Deine Module mit Status, Noten, ECTS, Versuch, geplantem " +
            "Semester und dem Bereich, in dem sie zählen, deine Zielnote und deinen Fortschritt im Studium.",
        ],
      },
      {
        symbol: "calendar",
        title: "Stundenplan und Termine",
        detail: "Fristen, Prüfungen, Anmeldungen und Inoffizielles aus dem Semester-Chat",
        text: [
          "Deinen Stundenplan mit Ausfällen und Raumänderungen, auch was im Semester-Chat steht, als inoffiziell markiert. " +
            "Termine, Fristen, Prüfungen und Anmeldungen, auch was du als erledigt markiert hast.",
        ],
      },
      {
        symbol: "checklist",
        title: "Lernplan und To-dos",
        detail: "Kapitel, Haken, Lernzeit und „Alles verstanden nach“",
        text: [
          `Deine To-dos und deinen Lernplan mit seinen Kapiteln, deinen Haken, deiner Lernzeit für heute und ${PLAN_SHARE}.`,
        ],
      },
      {
        symbol: "rectangle.stack",
        title: "Karteikarten mit Text und Lernstand",
        detail: "Jede Karte, was fällig ist, wie oft und wie gut du lernst",
        text: [
          CARD_READS,
          `Wie viele Karteikarten fällig sind, insgesamt und je Stapel mit seinem Namen, ${CARD_DAYS}. ` +
            `Je Stapel auch, wie gut du ihn kannst: ${DECK_STATS}.`,
        ],
      },
      {
        symbol: "square.grid.2x2",
        title: "Deine eigenen Seiten",
        detail: "Alles, was du dort einträgst, auch über deine Gesundheit",
        text: [PAGE_READS],
      },
      {
        symbol: "doc.text",
        title: "Text deiner PDFs aus ILIAS",
        detail: "Seite für Seite, die neuesten, zusammen bis 3 MB",
        text: [TEXT_READS],
      },
      {
        symbol: "folder",
        title: "Neues aus ILIAS",
        detail: "Neue und geänderte Titel, Auszüge aus Kursseiten",
        text: [
          "Aus ILIAS die Titel neuer und geänderter Unterlagen mit dem Ordner ihres Kurses, die Titel anderer neuer Einträge wie " +
            "Foren, Tests oder Übungen und kurze Auszüge geänderter Kursseiten.",
        ],
      },
      {
        symbol: "arrow.clockwise",
        title: "Zustand der App",
        detail: "Aktualisierung, Fehler, ob dein Login klappt",
        text: [
          "Dazu, wann die App zuletzt aktualisiert hat, ob dabei etwas schiefging und ob die Anmeldung bei der Uni klappt.",
        ],
      },
    ],
  },
  {
    label: "Was er ändert, ohne Nachfrage",
    rows: [
      {
        symbol: "checkmark.circle",
        title: "Haken im Lernplan",
        detail: `Und „Alles verstanden nach“, höchstens ${count(ASSISTANT_CHANGE_DAYS, "Tag", "Tage")} lang „Rückgängig“`,
        text: [CHANGES, PLAN],
      },
      {
        symbol: "plus.circle",
        title: "Neue Kartenstapel",
        detail: `Kommen dazu, ${count(DECK_ARRIVAL_DAYS, "Tag", "Tage")} lang „Rückgängig“`,
        text: [SENDS],
      },
      {
        symbol: "pencil",
        title: "Karten ändern und löschen",
        detail: `Auch Stapel umbenennen, höchstens ${count(ASSISTANT_CHANGE_DAYS, "Tag", "Tage")} lang „Rückgängig“`,
        text: [EDITS],
      },
      {
        symbol: "trash",
        title: "Kartenstapel löschen",
        detail: `Samt Karten, ${count(ASSISTANT_CHANGE_DAYS, "Tag", "Tage")} lang „Rückgängig“`,
        text: [DELETES],
      },
      {
        symbol: "square.and.pencil",
        title: "Eigene Seiten",
        detail: `Neue schlägt er nur vor, sonst höchstens ${count(ASSISTANT_CHANGE_DAYS, "Tag", "Tage")} lang „Rückgängig“`,
        text: [PAGES],
      },
    ],
  },
  {
    label: "Was er nie bekommt",
    rows: [
      {
        symbol: "lock",
        title: "Uni-Login, Mails, Notizen zu Terminen",
        detail: "Auch nicht deine Matrikelnummer",
        text: [`${NO_ACCOUNT} und deine Matrikelnummer.`],
      },
      {
        symbol: "doc",
        title: "Deine Dateien",
        detail: "Auch keine Bilder daraus und keine eigenen Dateien",
        text: [`Die ${NO_FILES}.`],
      },
    ],
  },
  {
    label: "Wo deine Daten liegen",
    rows: [
      {
        symbol: "server.rack",
        title: "Auf unserem Server",
        detail:
          "Verschlüsselt, bei Cloudflare in der EU. Zum Antworten und Prüfen liest der Server sie unverschlüsselt.",
        text: [
          "Die App schickt diese Daten verschlüsselt an den Server von Studium Autopilot bei Cloudflare, gespeichert in der EU. Öffnen " +
            "kann sie nur ein Assistent, den du mit einem Code oder in der App verbunden hast. Während er fragt, liest der Server sie " +
            "unverschlüsselt, um zu antworten, und speichert dabei nichts davon.",
        ],
      },
      {
        symbol: "bubble.left.and.text.bubble.right",
        title: "Im Chat deines Assistenten",
        detail: "Dort gelten die Regeln des Anbieters, auch fürs Speichern und Trainieren",
        text: [
          "Was dein Assistent liest, steht danach in deinem Chat. Dort gelten die Regeln seines Anbieters, etwa Anthropic oder OpenAI, " +
            "auch fürs Speichern und fürs Trainieren.",
        ],
      },
      {
        symbol: "clock.arrow.circlepath",
        title: "Bis du sie löschst",
        detail: "Sonst 30 Tage nach der letzten Übertragung. Sicherungen bleiben bis zu 7 Tage länger.",
        text: [
          "„Trennen“ beendet eine Verbindung sofort. „Alle trennen und löschen“ löscht alles auf dem Server sofort, Sicherungen bei " +
            "Cloudflare halten es noch bis zu 7 Tage. Schickt die App 30 Tage lang nichts, löscht der Server alles von selbst.",
        ],
      },
    ],
  },
];
