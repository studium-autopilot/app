import { describe, expect, it } from "vitest";
import { consentNotice } from "./consentNotice";
import { CONSENT_GROUPS } from "./consentText";

/**
 * What the consent says besides what the assistant reads (`consentFields.test.ts`), under the title of the row that opens it: a
 * statement that leaves the consent, or moves to a row that doesn't announce it, fails here. A new one needs a new consent version.
 */
const STATEMENTS: Readonly<Record<string, readonly string[]>> = {
  "Haken im Lernplan": [
    "Ändern kann er nur Haken und „Alles verstanden nach“ in deinem Lernplan, deine Kartenstapel mit ihren Karten und deine eigenen Seiten.",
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
    "deine anderen Stapel ändern sich dadurch nicht",
    "7 Tage lang, welcher Stapel neu ist, mit „Rückgängig“",
    "löscht einen Stapel, der noch wartet, sofort; angelegte bleiben",
  ],
  "Karten ändern und löschen": [
    "Karten in deinen Stapeln hinzufügen, umschreiben und löschen und einen Stapel umbenennen oder einem anderen Modul zuordnen",
    "liest der Server die Änderung und deine Karten unverschlüsselt",
    "bis die App sie abholt, höchstens 7 Tage",
    "übernimmt sie von selbst, aber nur von Verbindungen, die du bestätigt hast",
    "mit „Rückgängig“, höchstens 7 Tage lang und nur für die 20 neuesten Änderungen an Karten",
    "Eine umgeschriebene Karte behält ihren Lernstand, außer ihre Art oder ihre Lücken ändern sich, dann beginnt sie neu",
    "Was du selbst änderst, nachdem er die Änderung geschickt hat, bleibt",
    "eine neue Karte, mit der du schon gelernt hast, bleibt auch bei „Rückgängig“",
    "löscht ihre wartenden Änderungen sofort; übernommene bleiben",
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
  "Eigene Seiten": [
    "Eigene Seiten vorschlagen, eine Seite, die du hinzugefügt hast, umgestalten und dort Einträge ergänzen",
    "nur als Vorschlag, den du hinzufügst oder ablehnst, und löschen kann er keine",
    "liest der Server die Änderung und deine Seiten unverschlüsselt",
    "bis die App sie abholt, höchstens 7 Tage",
    "übernimmt sie von selbst, aber nur von Verbindungen, die du bestätigt hast",
    "mit „Rückgängig“, höchstens 7 Tage lang und nur für die 20 neuesten Änderungen an Seiten",
    "Was du eingetragen hast, bleibt gespeichert, auch wenn eine geänderte Seite es nicht mehr zeigt",
    "löscht ihre wartenden Änderungen sofort; übernommene bleiben",
  ],
  "Uni-Login, Mails, Notizen zu Terminen": ["Uni-Login", "Mails", "Notizen zu Terminen", "Matrikelnummer"],
  "Deine Dateien": [
    "Dateien deiner Unterlagen selbst mit ihren Bildern",
    "Dateien, die du selbst in den Ordner gelegt hast",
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
      /Noten[^]*Zielnote, Versuche, geplante Semester[^]*Semester-Chat[^]*Karteikarten mit Text[^]*Jede Karte[^]*eigenen Seiten[^]*Gesundheit[^]*Text deiner PDFs[^]*Seite für Seite/,
    );
    expect(group("Was er ändert, ohne Nachfrage")).toMatch(
      /Haken im Lernplan: [^\n]*höchstens 7 Tage[^]*Neue Kartenstapel: Kommen dazu[^]*Karten ändern und löschen: [^\n]*höchstens 7 Tage[^]*Kartenstapel löschen: Samt Karten[^]*Eigene Seiten: Neue schlägt er nur vor[^\n]*höchstens 7 Tage/,
    );
    expect(group("Wo deine Daten liegen")).toMatch(/unverschlüsselt[^]*Trainieren[^]*30 Tage[^]*7 Tage/);
  });

  it("tells a student who linked under an older consent what stays out in one sentence", () => {
    for (const from of [1, 2, 3, 4, 5, 6, 7, 8])
      expect(consentNotice(from).message).toContain(
        "Was nicht dabei ist: Dein Uni-Login, deine Mails, deine Notizen zu Terminen, die Dateien deiner Unterlagen selbst mit ihren Bildern, " +
          "Dateien, die du selbst in den Ordner gelegt hast und deine Matrikelnummer.",
      );
  });

  it("tells everyone who linked under an older consent what was always sent and is named only now", () => {
    for (const from of [1, 2, 3, 4, 5, 6])
      expect(consentNotice(from).message, `from ${from}`).toContain(
        "Dein Assistent bekommt auch deine Zielnote, den wievielten Versuch du bei einem Modul hast, für welches Semester du es " +
          "planst und wo es zählt, deine gewählte Variante, deine Lernzeit für heute und welche Termine du als erledigt markiert hast.",
      );
    expect(consentNotice(7).message).not.toContain("Zielnote");
  });

  it("tells everyone who linked before their own pages came what is read there, their health too, and what may change", () => {
    for (const from of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const { message } = consentNotice(from);
      expect(message, `from ${from}`).toContain("allem, was du dort einträgst und abhakst");
      expect(message, `from ${from}`).toContain("Gesundheit");
      expect(message, `from ${from}`).toContain("nur als Vorschlag, den du hinzufügst oder ablehnst");
    }
    expect(consentNotice(8).title).toBe("Neu: Eigene Seiten");
    expect(consentNotice(8).message).not.toContain("Den Text aller deiner Karten");
  });

  it("tells everyone who linked before the assistant got the cards what it reads of them and may do to them", () => {
    for (const from of [1, 2, 3, 4, 5, 6, 7]) {
      const { title, message } = consentNotice(from);
      expect(title, `from ${from}`).toContain("Kart");
      expect(message, `from ${from}`).toContain("Den Text aller deiner Karten mit Kapitel und Kartenart");
      expect(message, `from ${from}`).toContain("Karten in deinen Stapeln hinzufügen, umschreiben und löschen");
      expect(message, `from ${from}`).toContain("Ändern kann er nur Haken");
    }
  });
});
