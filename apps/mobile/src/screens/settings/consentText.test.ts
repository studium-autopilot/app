import { describe, expect, it } from "vitest";
import { CONSENT_GROUPS, consentNotice } from "./consentText";

/**
 * What the consent says besides what the assistant reads (`consentFields.test.ts`), under the title of the row that opens it: a
 * statement that leaves the consent, or moves to a row that doesn't announce it, fails here. A new one needs a new consent version.
 */
const STATEMENTS: Readonly<Record<string, readonly string[]>> = {
  "Haken im Lernplan": [
    "Ändern kann er nur Haken und „Alles verstanden nach“ in deinem Lernplan, löschen nur ganze Kartenstapel.",
    "Kapitel und Unterkapitel als verstanden abhaken oder Haken entfernen",
    "liest der Server die Änderung und deinen Lernplan unverschlüsselt",
    "bis die App sie abholt, höchstens 7 Tage",
    "mit „Rückgängig“, höchstens 7 Tage lang und nur für die 10 neuesten Änderungen",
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

describe("the assistant's consent", () => {
  it("opens every statement of the full text under the row that announces it", () => {
    const said = CONSENT_GROUPS.filter((group) => group.label !== "Was er liest").flatMap((group) => group.rows);
    expect(said.map((row) => row.title)).toEqual(Object.keys(STATEMENTS));
    for (const row of said)
      for (const statement of STATEMENTS[row.title] ?? [])
        expect(row.text.join(" "), `${row.title}: ${statement}`).toContain(statement);
  });

  it("says the uncomfortable things in the rows themselves, before anything is opened", () => {
    const group = (label: string) =>
      CONSENT_GROUPS.find((one) => one.label === label)
        ?.rows.map((row) => `${row.title}: ${row.detail}`)
        .join("\n");
    expect(group("Was er liest")).toMatch(
      /Noten[^]*Zielnote, Versuche, geplante Semester[^]*Semester-Chat[^]*Text deiner PDFs[^]*Seite für Seite/,
    );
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

  it("tells everyone who linked under an older consent what was always sent and is named only now", () => {
    for (const from of [1, 2, 3, 4, 5, 6])
      expect(consentNotice(from).message, `from ${from}`).toContain(
        "Dein Assistent bekommt auch deine Zielnote, den wievielten Versuch du bei einem Modul hast, für welches Semester du es " +
          "planst und wo es zählt, deine gewählte Variante, deine Lernzeit für heute und welche Termine du als erledigt markiert hast.",
      );
    expect(consentNotice(6).message).not.toContain("Kartenstapel");
  });
});
