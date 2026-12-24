/**
 * What linking an AI assistant means, all of it before the button (App Review 5.1.2(i): what data goes where, to whom, and how
 * it is deleted, before anything leaves the device). Short rows say what the assistant reads, what it changes, what it never gets
 * and where the data lie (Philip, 23.12.: nobody read the paragraphs); each row holds its part of the full text, which opens under
 * it (`AssistantConsent.tsx`). The text stands here once, so a row and its full words can't drift apart, and
 * `consentText.test.ts` holds the rows to every statement of the consent. A row may be shorter than its text, never sound smaller.
 *
 * It names everything the app sends (`services/connector/agentInput.ts`, `documentText.ts`); `consentFields.test.ts` holds it to
 * each field. A student who linked under an older consent is told once what it says now (`consentNotice`); until then the app
 * uploads none of what was new (`agentCards`, `sawPlan`), except what version 7 names, which was always sent.
 */
import type { SFSymbol } from "expo-symbols";
import { DECK_DAYS, PLAN_CHANGE_DAYS } from "@studium-autopilot/connector/client";
import { ASSISTANT_CHANGE_DAYS, MAX_ASSISTANT_CHANGES } from "../../state/assistantChanges";
import { DECK_ARRIVAL_DAYS } from "../../state/deckArrivals";
import { count } from "../../ui/text";

/** The part a student who linked before decks could be sent hasn't seen (`CONSENT_VERSION` 2), reworded when decks began to come in on their own (4). */
const SENDS_LABEL = "Was dein Assistent dir schicken kann";
/** The part a student who linked before the assistant could change the Lernplan hasn't seen (`CONSENT_VERSION` 3). */
const PLAN_LABEL = "Was dein Assistent im Lernplan ändern kann";
/** The part a student who linked before the assistant could delete decks hasn't seen (`CONSENT_VERSION` 6). */
const DELETES_LABEL = "Was dein Assistent löschen kann";
const NOT_INCLUDED_LABEL = "Was nicht dabei ist";
/**
 * The share, named as the Lernplan's settings sheet names it („Alles verstanden nach“), offering only what the sheet offers. With
 * the chapters and ticks it is what version 3 added to 1.0.0's „deinen Lernplan“.
 */
const PLAN_SHARE =
  "wann du alles verstanden haben willst („Alles verstanden nach“: 60, 70 oder 80 % der Zeit bis zur Prüfung)";
/**
 * The documents' text (`services/connector/documentText.ts`, version 5): what of the documents goes, beyond 1.0.0's titles. The
 * cap is the pack's (`MAX_TEXT_PACK_BYTES`), named as students know sizes.
 */
const TEXT_READS =
  "Den Text der PDF-Unterlagen aus ILIAS, die die App geladen hat, Seite für Seite mit Titel, Modul, Ordner und Änderungsdatum, " +
  "damit er darin suchen und Seiten lesen kann: die neuesten zuerst, zusammen bis 3 MB, darüber bleiben die ältesten weg.";
/** All an assistant can change, ahead of the parts that say how. Each notice says it too, and its lead claims no more. */
const CHANGES =
  "Ändern kann er nur Haken und „Alles verstanden nach“ in deinem Lernplan, löschen nur ganze Kartenstapel.";
/** How well the student knows a deck: the words of what it reads that 1.0.0's consent didn't have (version 2). */
const DECK_STATS =
  "wie viele Karten neu, im Lernen, jung, gefestigt oder ausgesetzt sind, ob er pausiert ist, wie oft du in den letzten 7 und 30 " +
  "Tagen Karten gelernt und wie oft davon gewusst hast, wie viel du behältst, wie viele Karten dir schwerfallen und wann du zuletzt " +
  "damit gelernt hast";

const SENDS =
  "Kartenstapel für Karteikarten. Beim Senden liest der Server einen Stapel unverschlüsselt, um ihn zu prüfen, und bewahrt ihn dann " +
  `verschlüsselt auf, bis die App ihn abholt, höchstens ${count(DECK_DAYS, "Tag", "Tage")}. Die App legt ihn von selbst als neuen Stapel an, ` +
  "aber nur von Verbindungen, die du bestätigt hast; an deinen anderen Karten ändert er nichts. Unter Karteikarten zeigt sie dir " +
  `${count(DECK_ARRIVAL_DAYS, "Tag", "Tage")} lang, welcher Stapel neu ist, mit „Rückgängig“, das ihn wieder löscht. „Trennen“ bei der Verbindung, ` +
  "die ihn geschickt hat, löscht einen Stapel, der noch wartet, sofort; angelegte bleiben.";
const PLAN =
  "Kapitel und Unterkapitel als verstanden abhaken oder Haken entfernen und „Alles verstanden nach“ auf 60, 70 oder 80 % der " +
  "Zeit bis zur Prüfung stellen. Beim Senden liest der Server die Änderung und deinen Lernplan unverschlüsselt, um sie zu prüfen, " +
  `und bewahrt sie dann verschlüsselt auf, bis die App sie abholt, höchstens ${count(PLAN_CHANGE_DAYS, "Tag", "Tage")}. Die App ` +
  "übernimmt sie von selbst, aber nur von Verbindungen, die du bestätigt hast, und zeigt dir auf Heute und im Lernplan, was sich " +
  `geändert hat, mit „Rückgängig“, höchstens ${count(ASSISTANT_CHANGE_DAYS, "Tag", "Tage")} lang und nur für die ${MAX_ASSISTANT_CHANGES} neuesten ` +
  "Änderungen. Was du selbst änderst, nachdem er sie geschickt hat, bleibt. „Trennen“ bei der Verbindung, " +
  "die sie geschickt hat, löscht ihre wartenden Änderungen sofort; übernommene bleiben, „Rückgängig“ geht weiter. Sonst ändert er " +
  "an deinem Lernplan nichts.";
const DELETES =
  "Ganze Kartenstapel mit ihren Karten; dafür sieht er zu jedem Stapel eine Kennung. Beim Senden liest der Server, welche Stapel " +
  "weg sollen, und deine Stapel unverschlüsselt, um es zu prüfen, und bewahrt es dann verschlüsselt auf, bis die App es abholt, " +
  `höchstens ${count(PLAN_CHANGE_DAYS, "Tag", "Tage")}. Die App löscht die Stapel von selbst, aber nur von Verbindungen, die du ` +
  `bestätigt hast, und zeigt dir ${count(ASSISTANT_CHANGE_DAYS, "Tag", "Tage")} lang unter Karteikarten, auf Heute und im Lernplan, ` +
  "welche Stapel weg sind, mit „Rückgängig“, das sie mit ihren Karten zurückholt. Dein Lernstand bleibt dabei erhalten. „Trennen“ " +
  "bei der Verbindung, die es geschickt hat, löscht, was noch wartet, sofort.";
/** What stays on the device, in the two parts its rows name; the notices say it in one sentence (`NOT_INCLUDED`). */
const NO_ACCOUNT = "Dein Uni-Login, deine Mails, deine Notizen";
const NO_FILES = "Dateien deiner Unterlagen selbst mit ihren Bildern, Dateien, die du selbst in den Ordner gelegt hast";
const NO_CARDS = "der Inhalt deiner Karteikarten";
const NOT_INCLUDED = `${NO_ACCOUNT}, die ${NO_FILES}, ${NO_CARDS} und deine Matrikelnummer.`;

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
  "Dein Assistent liest dein Studium und den Text deiner PDFs. Er kann Haken im Lernplan ändern und Kartenstapel anlegen und löschen. " +
  "Uni-Login, Mails und Notizen bekommt er nie.";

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
        title: "Lernstand der Karteikarten",
        detail: "Stapel, Fälliges, wie oft und wie gut du lernst",
        text: [
          "Wie viele Karteikarten fällig sind, insgesamt und je Stapel mit seinem Namen. " +
            `Je Stapel auch, wie gut du ihn kannst: ${DECK_STATS}.`,
        ],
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
        symbol: "trash",
        title: "Kartenstapel löschen",
        detail: `Samt Karten, ${count(ASSISTANT_CHANGE_DAYS, "Tag", "Tage")} lang „Rückgängig“`,
        text: [DELETES],
      },
    ],
  },
  {
    label: "Was er nie bekommt",
    rows: [
      {
        symbol: "lock",
        title: "Uni-Login, Mails, Notizen",
        detail: "Auch nicht deine Matrikelnummer",
        text: [`${NO_ACCOUNT} und deine Matrikelnummer.`],
      },
      {
        symbol: "doc",
        title: "Dateien und Karteninhalte",
        detail: "Auch keine Bilder und keine eigenen Dateien",
        text: [`Die ${NO_FILES} und ${NO_CARDS}.`],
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

/** The notices' lead for what version 4 changed about decks. */
const ARRIVING =
  "Ein Kartenstapel, den dein Assistent schickt, kommt jetzt von selbst als neuer Stapel dazu, ohne „Übernehmen“.";

/** The notices' sentence for what version 5 added: the documents' text, in the reading part's words. */
const TEXT_NEW = `Dein Assistent liest jetzt auch ${TEXT_READS.replace(/^Den /, "den ")}`;

/** The notices' lead for what version 6 added: deleting decks. */
const DELETES_NEW = "Dein Assistent kann jetzt Kartenstapel löschen, mit „Rückgängig“ in der App.";

/** The notices' sentences for what version 7 names: always sent, so nothing is new but the words. */
const ALWAYS_READ =
  "Dein Assistent bekommt auch deine Zielnote, den wievielten Versuch du bei einem Modul hast, für welches Semester du es planst " +
  "und wo es zählt, deine gewählte Variante, deine Lernzeit für heute und welche Termine du als erledigt markiert hast. Das war " +
  "schon so, stand aber nicht in „Was dein Assistent darf“.";

/** The parts a notice repeats in full, under their labels. */
const NOTICE_PARTS = {
  [SENDS_LABEL]: SENDS,
  [PLAN_LABEL]: PLAN,
  [DELETES_LABEL]: DELETES,
  [NOT_INCLUDED_LABEL]: NOT_INCLUDED,
} as const;

/**
 * The one-time notice of what the consent says now that it didn't when the student linked (`from`, the version they agreed to or
 * were told of): a short lead in the consent's own words for what the assistant reads now and the sentence on
 * what it can change (the lead claims no more), then each part that is new to them. From 6 only the words are new
 * (`ALWAYS_READ`), which every older notice says too. From 5 deleting decks is new; from 4 also
 * the documents' text, with what stays out; from 3 also how a deck comes in; from 2 also the Lernplan; from 1 also each deck's
 * statistics.
 */
export function consentNotice(from: number): { title: string; message: string } {
  const plan = `Dein Assistent sieht deinen Lernplan jetzt mit seinen Kapiteln, deinen Haken und ${PLAN_SHARE}.`;
  const parts = (...labels: (keyof typeof NOTICE_PARTS)[]) =>
    labels.map((label) => `${label}: ${NOTICE_PARTS[label]}`).join("\n\n");
  if (from >= 6) return { title: "Ergänzt: Was dein Assistent liest", message: ALWAYS_READ };
  if (from >= 5) {
    return {
      title: "Neu: Kartenstapel löschen",
      message: `${DELETES_NEW} ${CHANGES}\n\n${ALWAYS_READ}\n\n${parts(DELETES_LABEL)}`,
    };
  }
  if (from >= 4) {
    return {
      title: "Neu: Text deiner Unterlagen und Stapel löschen",
      message: `${TEXT_NEW} ${DELETES_NEW} ${CHANGES}\n\n${ALWAYS_READ}\n\n${parts(DELETES_LABEL, NOT_INCLUDED_LABEL)}`,
    };
  }
  if (from >= 3) {
    return {
      title: "Neu: Unterlagen und Kartenstapel",
      message: `${ARRIVING} ${TEXT_NEW} ${DELETES_NEW} ${CHANGES}\n\n${ALWAYS_READ}\n\n${parts(SENDS_LABEL, DELETES_LABEL, NOT_INCLUDED_LABEL)}`,
    };
  }
  if (from >= 2) {
    return {
      title: "Neu: Unterlagen, Lernplan und Kartenstapel",
      message: `${plan} ${ARRIVING} ${TEXT_NEW} ${DELETES_NEW} ${CHANGES}\n\n${ALWAYS_READ}\n\n${parts(PLAN_LABEL, SENDS_LABEL, DELETES_LABEL, NOT_INCLUDED_LABEL)}`,
    };
  }
  return {
    title: "Neu: Unterlagen, Lernstand, Kartenstapel und Lernplan",
    message:
      `Dein Assistent sieht jetzt auch, wie gut du jeden Stapel kannst. Dazu je Stapel: ${DECK_STATS}.\n\n${plan} Er kann dir ` +
      `Kartenstapel schicken. ${TEXT_NEW} ${DELETES_NEW} ${CHANGES}\n\n${ALWAYS_READ}\n\n${parts(SENDS_LABEL, PLAN_LABEL, DELETES_LABEL, NOT_INCLUDED_LABEL)}`,
  };
}
