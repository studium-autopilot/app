/** Journey definitions (Einstellungen › Notion, against the stand-in of `--notion`) for scripts/journeys.mjs. */
import { aria, expect, IPHONE, monday, tap } from "../journeys-args.mjs";

const CONNECT = ["--role", "button", "--tap-exact", "Zustimmen und verbinden"];
const journey = (id, args) => ({
  id,
  area: "einstellungen",
  covers: ["einst-notion"],
  args: [...monday("10:00"), ...IPHONE, "--route", "/einstellungen/notion", ...args],
});

export const notionJourneys = [
  // Before the button: what goes (the documents alone unless more is picked), what never does, each part's words on a tap.
  journey("notion-connect", [
    ...expect(
      "IM EINZELNEN",
      "Alle Dateien aus ILIAS, neue Versionen auch",
      "Noten, Mails, Karteikarten",
      "Bei Notion Labs, Inc. in den USA",
    ),
    ...tap("Zurück in die App"),
    ...expect("Seiten, in denen du etwas geschrieben hast, löscht die App nie."),
    ...CONNECT,
    ...expect("Mein Notion", "Zuletzt", "Dateien"),
    "--role",
    "button",
    "--tap-exact",
    "Unterlagen",
    ...expect("opened: https://app.notion.com/p/"),
  ]),
  // Another part is a switch away.
  journey("notion-calendar", [
    ...CONNECT,
    ...expect("Zuletzt"),
    "--role",
    "switch",
    ...tap("Kalender"),
    ...aria('button "Kalender"'),
  ]),
  // Leaving asks first and says what stays.
  journey("notion-leave", [
    ...CONNECT,
    ...expect("Zuletzt"),
    ...tap("Verbindung trennen"),
    ...expect("Was in deinem Notion liegt, bleibt mit deinen Notizen dort."),
    "--tap-exact",
    "Trennen",
    ...aria('button "Zustimmen und verbinden"'),
  ]),
  journey("notion-denied", [
    "--notion",
    "denied",
    ...CONNECT,
    ...expect("Nicht verbunden: Du hast Notion den Zugriff nicht erlaubt."),
    ...aria('button "Zustimmen und verbinden"'),
  ]),
  // A workspace that takes no new pages: said in words, with a way to try again.
  journey("notion-blocked", [
    "--notion",
    "blocked",
    ...CONNECT,
    ...expect("Notion nimmt nichts Neues an.", "Noch einmal versuchen"),
  ]),
  // A plan that takes only small files: said, with the way to the one students get for free.
  journey("notion-small", [
    "--notion",
    "small",
    ...CONNECT,
    ...expect("nur als Link zu ILIAS", "zu groß für deinen Notion-Tarif"),
    ...tap("Education Plan holen"),
    ...expect("opened: https://www.notion.com/de/help/notion-for-education"),
  ]),
  journey("notion-desktop", ["--desktop", ...expect("Noch nicht in der Windows-App")]),
];
