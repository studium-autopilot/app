import { describe, expect, it } from "vitest";
import { CONSENT_GROUPS, consentNotice } from "./consentText";

/**
 * Every statement a student agrees to (`CONSENT_VERSION` 6), under the title of the row that opens it: one that leaves the
 * consent, or moves to a row that doesn't announce it, fails here. A new statement needs a new consent version.
 */
const STATEMENTS: Readonly<Record<string, readonly string[]>> = {
  "Module, Noten, Fortschritt": [
    "Deinen Studiengang und dein Fachsemester",
    "Deine Module mit Status, Noten und ECTS",
    "deinen Fortschritt im Studium",
  ],
  "Stundenplan und Termine": [
    "Deinen Stundenplan mit Ausfällen und Raumänderungen",
    "was im Semester-Chat steht, als inoffiziell markiert",
    "Termine, Fristen, Prüfungen und Anmeldungen",
  ],
  "Lernplan und To-dos": ["Deine To-dos", "deinen Lernplan mit seinen Kapiteln, deinen Haken", "60, 70 oder 80 %"],
  "Lernstand der Karteikarten": [
    "Wie viele Karteikarten fällig sind, insgesamt und je Stapel mit seinem Namen",
    "wie viele Karten neu, im Lernen, jung, gefestigt oder ausgesetzt sind, ob er pausiert ist",
    "wie oft du in den letzten 7 und 30 Tagen Karten gelernt und wie oft davon gewusst hast",
    "wie viel du behältst, wie viele Karten dir schwerfallen und wann du zuletzt damit gelernt hast",
  ],
  "Text deiner PDFs aus ILIAS": [
    "Den Text der PDF-Unterlagen aus ILIAS, die die App geladen hat, Seite für Seite",
    "mit Titel, Modul, Ordner und Änderungsdatum",
    "die neuesten zuerst, zusammen bis 3 MB",
  ],
  "Neues aus ILIAS": [
    "die Titel neuer und geänderter Unterlagen mit dem Ordner ihres Kurses",
    "die Titel anderer neuer Einträge wie Foren, Tests oder Übungen",
    "kurze Auszüge geänderter Kursseiten",
  ],
  "Zustand der App": [
    "wann die App zuletzt aktualisiert hat, ob dabei etwas schiefging",
    "ob die Anmeldung bei der Uni klappt",
  ],
  "Haken im Lernplan": [
    "Ändern kann er nur Haken und „Alles verstanden nach“ in deinem Lernplan, löschen nur ganze Kartenstapel.",
    "Kapitel und Unterkapitel als verstanden abhaken oder Haken entfernen",
    "liest der Server die Änderung und deinen Lernplan unverschlüsselt",
    "bis die App sie abholt, höchstens 7 Tage",
    "übernimmt sie von selbst, aber nur von Verbindungen, die du bestätigt hast",
    "Was du selbst änderst, nachdem er sie geschickt hat, bleibt",
    "löscht ihre wartenden Änderungen sofort; übernommene bleiben",
    "Sonst ändert er an deinem Lernplan nichts",
  ],
  "Neue Kartenstapel": [
    "liest der Server einen Stapel unverschlüsselt",
    "bis die App ihn abholt, höchstens 14 Tage",
    "legt ihn von selbst als neuen Stapel an, aber nur von Verbindungen, die du bestätigt hast",
    "an deinen anderen Karten ändert er nichts",
    "7 Tage lang, welcher Stapel neu ist, mit „Rückgängig“",
    "löscht einen Stapel, der noch wartet, sofort; angelegte bleiben",
  ],
  "Kartenstapel löschen": [
    "Ganze Kartenstapel mit ihren Karten; dafür sieht er zu jedem Stapel eine Kennung",
    "und deine Stapel unverschlüsselt",
    "bis die App es abholt, höchstens 7 Tage",
    "Die App löscht die Stapel von selbst, aber nur von Verbindungen, die du bestätigt hast",
    "7 Tage lang unter Karteikarten, auf Heute und im Lernplan",
    "Dein Lernstand bleibt dabei erhalten",
    "löscht, was noch wartet, sofort",
  ],
  "Uni-Login, Mails, Notizen": ["Uni-Login", "Mails", "Notizen", "Matrikelnummer"],
  "Dateien und Karteninhalte": [
    "Dateien deiner Unterlagen selbst mit ihren Bildern",
    "Dateien, die du selbst in den Ordner gelegt hast",
    "der Inhalt deiner Karteikarten",
  ],
  "Auf unserem Server": [
    "verschlüsselt an den Server von Studium Autopilot bei Cloudflare, gespeichert in der EU",
    "nur ein Assistent, den du mit einem Code oder in der App verbunden hast",
    "liest der Server sie unverschlüsselt, um zu antworten, und speichert dabei nichts davon",
  ],
  "Im Chat deines Assistenten": [
    "steht danach in deinem Chat",
    "die Regeln seines Anbieters, etwa Anthropic oder OpenAI, auch fürs Speichern und fürs Trainieren",
  ],
  "Bis du sie löschst": [
    "„Trennen“ beendet eine Verbindung sofort",
    "„Alle trennen und löschen“ löscht alles auf dem Server sofort",
    "Sicherungen bei Cloudflare halten es noch bis zu 7 Tage",
    "Schickt die App 30 Tage lang nichts, löscht der Server alles von selbst",
  ],
};

const rows = CONSENT_GROUPS.flatMap((group) => group.rows);

describe("the assistant's consent", () => {
  it("opens every statement of the full text under the row that announces it", () => {
    expect(rows.map((row) => row.title)).toEqual(Object.keys(STATEMENTS));
    for (const row of rows)
      for (const statement of STATEMENTS[row.title] ?? [])
        expect(row.text.join(" "), `${row.title}: ${statement}`).toContain(statement);
  });

  it("says the uncomfortable things in the rows themselves, before anything is opened", () => {
    const group = (label: string) =>
      CONSENT_GROUPS.find((one) => one.label === label)
        ?.rows.map((row) => `${row.title}: ${row.detail}`)
        .join("\n");
    expect(group("Was er liest")).toMatch(/Noten[^]*Semester-Chat[^]*Text deiner PDFs[^]*Seite für Seite/);
    expect(group("Was er ändert, ohne Nachfrage")).toMatch(
      /Haken im Lernplan: [^\n]*höchstens 7 Tage[^]*Neue Kartenstapel: Kommen dazu[^]*Kartenstapel löschen: Samt Karten/,
    );
    expect(group("Wo deine Daten liegen")).toMatch(/unverschlüsselt[^]*Trainieren[^]*30 Tage[^]*7 Tage/);
  });

  it("tells a student who linked under an older consent what stays out in one sentence", () => {
    for (const from of [1, 2, 3, 4])
      expect(consentNotice(from).message).toContain(
        "Was nicht dabei ist: Dein Uni-Login, deine Mails, deine Notizen, die Dateien deiner Unterlagen selbst mit ihren Bildern, " +
          "Dateien, die du selbst in den Ordner gelegt hast, der Inhalt deiner Karteikarten und deine Matrikelnummer.",
      );
  });
});
