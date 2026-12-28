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
  // Before the button: what goes, what never does, and each part's full words on a tap.
  journey("notion-connect", [
    ...expect("WAS ABGEGLICHEN WIRD", "Noten, Unterlagen, Mails, Karteikarten", "Bei Notion Labs, Inc. in den USA"),
    ...tap("Zurück in die App"),
    ...expect("Seiten, in denen du etwas geschrieben hast, löscht die App nie."),
    ...CONNECT,
    ...aria('button "In Notion öffnen'),
    ...expect("Mein Notion", "Zuletzt"),
    "--role",
    "button",
    ...tap("In Notion öffnen"),
    ...expect("opened: https://app.notion.com/p/"),
  ]),
  // Paused and gone: the switch says it, leaving asks first and says what stays.
  journey("notion-leave", [
    ...CONNECT,
    ...expect("Zuletzt"),
    ...tap("Verbindung trennen"),
    ...expect("Die Seite bleibt mit deinen Notizen in deinem Notion."),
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
    ...expect("Notion nimmt keine neuen Seiten an.", "Noch einmal versuchen"),
  ]),
  journey("notion-desktop", ["--desktop", ...expect("Noch nicht in der Windows-App")]),
];
