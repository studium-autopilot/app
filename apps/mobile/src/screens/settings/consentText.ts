/**
 * What linking an AI assistant means, all of it before the button (App Review 5.1.2(i): what data goes where, to whom, and how
 * it is deleted, before anything leaves the device): what the assistant reads, naming every part of the snapshot the app sends
 * (`services/connector/agentInput.ts`, held to it by `consentText.test.ts`), what it doesn't, where the data lie and who can read
 * them when, what the assistant may send (a deck of cards the app adds on its own from a confirmed connection, with Rückgängig,
 * `docs/connector.md` › Inbox), what the
 * assistant's provider does, what it may change in the Lernplan (ticks and the share, `docs/connector.md` › Inbox), which decks
 * it may delete (consent 6, with Rückgängig), and deleting. The privacy policy's section says the same (`docs/datenschutz.md`). A student who linked under an older consent is told
 * once what it says now (`consentNotice`); until then the app uploads none of what it didn't name (`agentCards`, `sawPlan`).
 */
import { DECK_DAYS, PLAN_CHANGE_DAYS } from "@studium-autopilot/connector/client";
import { ASSISTANT_CHANGE_DAYS } from "../../state/assistantChanges";
import { DECK_ARRIVAL_DAYS } from "../../state/deckArrivals";
import { count } from "../../ui/text";

/** The part a student who linked before decks could be sent hasn't seen (`CONSENT_VERSION` 2), reworded when decks began to come in on their own (4). */
const SENDS_LABEL = "Was dein Assistent dir schicken kann";
/** The part a student who linked before the assistant could change the Lernplan hasn't seen (`CONSENT_VERSION` 3). */
const PLAN_LABEL = "Was dein Assistent im Lernplan ändern kann";
/** The part a student who linked before the assistant could delete decks hasn't seen (`CONSENT_VERSION` 6). */
const DELETES_LABEL = "Was dein Assistent löschen kann";
/**
 * What of the Lernplan the assistant reads beyond 1.0.0's „deinen Lernplan“: the words version 3 added. The share is named as
 * the Lernplan's settings sheet names it („Alles verstanden nach“), and offers only what the sheet offers.
 */
const PLAN_READS =
  "mit seinen Kapiteln, deinen Haken und wann du alles verstanden haben willst („Alles verstanden nach“: 60, 70 oder 80 % der " +
  "Zeit bis zur Prüfung)";
/**
 * The documents' text (`services/connector/documentText.ts`, version 5): what of the documents goes, beyond 1.0.0's titles. The
 * cap is the pack's (`MAX_TEXT_PACK_BYTES`), named as students know sizes.
 */
const TEXT_READS =
  "Den Text der PDF-Unterlagen aus ILIAS, die die App geladen hat, Seite für Seite mit Titel, Modul, Ordner und Änderungsdatum, " +
  "damit er darin suchen und Seiten lesen kann: die neuesten zuerst, zusammen bis 3 MB, darüber bleiben die ältesten weg.";
/** The reading part's last sentence: all an assistant can change. Each notice says it too, and its lead claims no more. */
const CHANGES =
  "Ändern kann er nur Haken und „Alles verstanden nach“ in deinem Lernplan, löschen nur ganze Kartenstapel.";
/** How well the student knows a deck: the words of "Was dein Assistent lesen kann" that 1.0.0's consent didn't have (version 2). */
const DECK_STATS =
  "wie viele Karten neu, im Lernen, jung, gefestigt oder ausgesetzt sind, ob er pausiert ist, wie oft du in den letzten 7 und 30 " +
  "Tagen Karten gelernt und wie oft davon gewusst hast, wie viel du behältst, wie viele Karten dir schwerfallen und wann du zuletzt " +
  "damit gelernt hast";

export const CONSENT_PARTS: readonly { label: string; text: string }[] = [
  {
    label: "Was dein Assistent lesen kann",
    text:
      "Deinen Studiengang und dein Fachsemester. Deinen Stundenplan mit Ausfällen und Raumänderungen, auch was im Semester-Chat steht, " +
      "als inoffiziell markiert. Termine, Fristen, Prüfungen und Anmeldungen. Deine Module mit Status, Noten und ECTS und deinen " +
      `Fortschritt im Studium. Deine To-dos und deinen Lernplan ${PLAN_READS}. Wie viele Karteikarten fällig sind, insgesamt und je Stapel mit seinem ` +
      `Namen. Je Stapel auch, wie gut du ihn kannst: ${DECK_STATS}. Aus ILIAS die Titel neuer und geänderter Unterlagen ` +
      "mit dem Ordner ihres Kurses, die Titel anderer neuer Einträge wie Foren, Tests oder Übungen und kurze Auszüge geänderter " +
      `Kursseiten. ${TEXT_READS} Dazu, wann die App zuletzt aktualisiert hat, ob dabei etwas schiefging und ob die Anmeldung bei der Uni ` +
      `klappt. ${CHANGES}`,
  },
  {
    label: "Was nicht dabei ist",
    text:
      "Dein Uni-Login, deine Mails, deine Notizen, die Dateien deiner Unterlagen selbst mit ihren Bildern, Dateien, die du selbst in " +
      "den Ordner gelegt hast, der Inhalt deiner Karteikarten und deine Matrikelnummer.",
  },
  {
    label: "Wo die Daten liegen",
    text:
      "Die App schickt diese Daten verschlüsselt an den Server von Studium Autopilot bei Cloudflare, gespeichert in der EU. Öffnen kann sie " +
      "nur ein Assistent, den du mit einem Code oder in der App verbunden hast. Während er fragt, liest der Server sie unverschlüsselt, um zu antworten, " +
      "und speichert dabei nichts davon.",
  },
  {
    label: SENDS_LABEL,
    text:
      "Kartenstapel für Karteikarten. Beim Senden liest der Server einen Stapel unverschlüsselt, um ihn zu prüfen, und bewahrt ihn dann " +
      `verschlüsselt auf, bis die App ihn abholt, höchstens ${count(DECK_DAYS, "Tag", "Tage")}. Die App legt ihn von selbst als neuen Stapel an, ` +
      "aber nur von Verbindungen, die du bestätigt hast; an deinen anderen Karten ändert er nichts. Unter Karteikarten zeigt sie dir " +
      `${count(DECK_ARRIVAL_DAYS, "Tag", "Tage")} lang, welcher Stapel neu ist, mit „Rückgängig“, das ihn wieder löscht. „Trennen“ bei der Verbindung, ` +
      "die ihn geschickt hat, löscht einen Stapel, der noch wartet, sofort; angelegte bleiben.",
  },
  {
    label: PLAN_LABEL,
    text:
      "Kapitel und Unterkapitel als verstanden abhaken oder Haken entfernen und „Alles verstanden nach“ auf 60, 70 oder 80 % der " +
      "Zeit bis zur Prüfung stellen. Beim Senden liest der Server die Änderung und deinen Lernplan unverschlüsselt, um sie zu prüfen, " +
      `und bewahrt sie dann verschlüsselt auf, bis die App sie abholt, höchstens ${count(PLAN_CHANGE_DAYS, "Tag", "Tage")}. Die App ` +
      "übernimmt sie von selbst, aber nur von Verbindungen, die du bestätigt hast, und zeigt dir auf Heute und im Lernplan, was sich " +
      "geändert hat, mit „Rückgängig“. Was du selbst änderst, nachdem er sie geschickt hat, bleibt. „Trennen“ bei der Verbindung, " +
      "die sie geschickt hat, löscht ihre wartenden Änderungen sofort; übernommene bleiben, „Rückgängig“ geht weiter. Sonst ändert er " +
      "an deinem Lernplan nichts.",
  },
  {
    label: DELETES_LABEL,
    text:
      "Ganze Kartenstapel mit ihren Karten; dafür sieht er zu jedem Stapel eine Kennung. Beim Senden liest der Server, welche Stapel " +
      "weg sollen, und deine Stapel unverschlüsselt, um es zu prüfen, und bewahrt es dann verschlüsselt auf, bis die App es abholt, " +
      `höchstens ${count(PLAN_CHANGE_DAYS, "Tag", "Tage")}. Die App löscht die Stapel von selbst, aber nur von Verbindungen, die du ` +
      `bestätigt hast, und zeigt dir ${count(ASSISTANT_CHANGE_DAYS, "Tag", "Tage")} lang unter Karteikarten, auf Heute und im Lernplan, ` +
      "welche Stapel weg sind, mit „Rückgängig“, das sie mit ihren Karten zurückholt. Dein Lernstand bleibt dabei erhalten. „Trennen“ " +
      "bei der Verbindung, die es geschickt hat, löscht, was noch wartet, sofort.",
  },
  {
    label: "Was der Anbieter deines Assistenten damit macht",
    text:
      "Was dein Assistent liest, steht danach in deinem Chat. Dort gelten die Regeln seines Anbieters, etwa Anthropic oder OpenAI, auch " +
      "fürs Speichern und fürs Trainieren.",
  },
  {
    label: "Löschen",
    text:
      "„Trennen“ beendet eine Verbindung sofort. „Alle trennen und löschen“ löscht alles auf dem Server sofort, Sicherungen bei Cloudflare " +
      "halten es noch bis zu 7 Tage. Schickt die App 30 Tage lang nichts, löscht der Server alles von selbst.",
  },
];

/** The notices' lead for what version 4 changed about decks. */
const ARRIVING =
  "Ein Kartenstapel, den dein Assistent schickt, kommt jetzt von selbst als neuer Stapel dazu, ohne „Übernehmen“.";

/** The notices' sentence for what version 5 added: the documents' text, in the reading part's words. */
const TEXT_NEW = `Dein Assistent liest jetzt auch ${TEXT_READS.replace(/^Den /, "den ")}`;

/** The notices' lead for what version 6 added: deleting decks. */
const DELETES_NEW = "Dein Assistent kann jetzt Kartenstapel löschen, mit „Rückgängig“ in der App.";
const NOT_INCLUDED = "Was nicht dabei ist";

/**
 * The one-time notice of what the consent says now that it didn't when the student linked (`from`, the version they agreed to or
 * were told of): a short lead in the consent's own words for what the assistant reads now and the reading part's sentence on
 * what it can change (the lead claims no more), then each part that is new to them. From 5 that is deleting decks; from 4 also
 * the documents' text, with what stays out; from 3 also how a deck comes in; from 2 also the Lernplan; from 1 also each deck's
 * statistics.
 */
export function consentNotice(from: number): { title: string; message: string } {
  const part = (label: string) => `${label}: ${CONSENT_PARTS.find((one) => one.label === label)?.text ?? ""}`;
  const plan = `Dein Assistent sieht deinen Lernplan jetzt ${PLAN_READS}.`;
  const parts = (...labels: string[]) => labels.map(part).join("\n\n");
  if (from >= 5)
    return { title: "Neu: Kartenstapel löschen", message: `${DELETES_NEW} ${CHANGES}\n\n${parts(DELETES_LABEL)}` };
  if (from >= 4) {
    return {
      title: "Neu: Text deiner Unterlagen und Stapel löschen",
      message: `${TEXT_NEW} ${DELETES_NEW} ${CHANGES}\n\n${parts(DELETES_LABEL, NOT_INCLUDED)}`,
    };
  }
  if (from >= 3) {
    return {
      title: "Neu: Unterlagen und Kartenstapel",
      message: `${ARRIVING} ${TEXT_NEW} ${DELETES_NEW} ${CHANGES}\n\n${parts(SENDS_LABEL, DELETES_LABEL, NOT_INCLUDED)}`,
    };
  }
  if (from >= 2) {
    return {
      title: "Neu: Unterlagen, Lernplan und Kartenstapel",
      message: `${plan} ${ARRIVING} ${TEXT_NEW} ${DELETES_NEW} ${CHANGES}\n\n${parts(PLAN_LABEL, SENDS_LABEL, DELETES_LABEL, NOT_INCLUDED)}`,
    };
  }
  return {
    title: "Neu: Unterlagen, Lernstand, Kartenstapel und Lernplan",
    message:
      `Dein Assistent sieht jetzt auch, wie gut du jeden Stapel kannst. Dazu je Stapel: ${DECK_STATS}.\n\n${plan} Er kann dir ` +
      `Kartenstapel schicken. ${TEXT_NEW} ${DELETES_NEW} ${CHANGES}\n\n${parts(SENDS_LABEL, PLAN_LABEL, DELETES_LABEL, NOT_INCLUDED)}`,
  };
}
