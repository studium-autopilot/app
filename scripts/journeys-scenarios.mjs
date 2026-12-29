/**
 * The journey suite's journeys of the scenarios on top of the demo (`--central`, `--mensa`, `--mail`):
 * one journey per switch value, since each is a page load of its own. The rules of `journeys.mjs` hold; each check here fails
 * without its switch (the map's lines say how).
 */
import { aria, ecoba, expect, IPHONE, monday, next, tap } from "./journeys-args.mjs";

const MENSA = [...monday("12:00"), ...IPHONE, "--route", "/mensa"];
const MAIL = [...monday("10:00"), ...IPHONE];
/** A new mail to one address, sent from the sheet. */
const SEND = [
  "--field",
  "An",
  "--type",
  "anna@example.org",
  "--field",
  "Betreff",
  "--type",
  "Betreff Test",
  ...tap("Senden"),
];

export const SCENARIO_JOURNEYS = [
  {
    // The emergency stop once the demo synced: a pull brings it, Heute says so, Einstellungen › Daten shows "Pause".
    id: "scenario-central-paused",
    area: "einstellungen",
    covers: ["einst-central"],
    args: [
      "--central",
      "paused",
      ...monday("14:00"),
      ...IPHONE,
      "--pull",
      ...expect("Zentrale Termine sind gerade angehalten. Du siehst den letzten Stand."),
      "--link",
      "/einstellungen/daten",
      ...aria('button "Zentrale Daten Pause Termine und Lehrveranstaltungen für alle · 14:00"'),
    ],
  },
  {
    // A manifest the app can't read: the data and its time stay, the row says "Veraltet".
    id: "scenario-central-stale",
    area: "einstellungen",
    covers: ["einst-central"],
    args: [
      "--central",
      "stale",
      ...monday("14:00"),
      ...IPHONE,
      "--pull",
      "--link",
      "/einstellungen/daten",
      ...aria('button "Zentrale Daten Veraltet Termine und Lehrveranstaltungen für alle · 14:00"'),
    ],
  },
  {
    // The first start with central data: six steps, the fifth the interests with the groups.
    id: "scenario-interests",
    area: "einrichtung",
    covers: ["einr-interests"],
    args: [
      "--no-demo",
      "--central",
      "bundled",
      ...monday("14:00"),
      ...IPHONE,
      ...tap("Los geht"),
      ...aria('progressbar "Schritt 1 von 6"'),
      ...ecoba,
      ...next(4),
      ...aria('heading "Was interessiert dich?" [level=1]', 'checkbox "Fachbereich Wirtschaftswissenschaft" [checked]'),
    ],
  },
  {
    id: "scenario-mensa-down",
    area: "mensa",
    covers: ["mensa-offline"],
    args: [
      "--mensa",
      "down",
      ...MENSA,
      ...expect("Studierendenwerk nicht erreichbar", "Den Speiseplan konnte die App nicht laden."),
      ...aria('button "Aktualisieren"'),
    ],
  },
  {
    id: "scenario-mensa-broken",
    area: "mensa",
    covers: ["mensa-offline"],
    args: [
      "--mensa",
      "broken",
      ...MENSA,
      ...expect("Speiseplan nicht lesbar", "Den Speiseplan konnte die App nicht lesen."),
      ...aria('button "Beim Studierendenwerk ansehen"'),
    ],
  },
  {
    id: "scenario-mensa-partial",
    area: "mensa",
    covers: ["mensa-offline"],
    args: ["--mensa", "partial", ...MENSA, ...expect("Aktualisiert 12:00", "2 Einträge des Speiseplans nicht lesbar")],
  },
  {
    // Monday to Wednesday lie in the closure although the feed lists them: the page opens on Thursday.
    id: "scenario-mensa-break",
    area: "mensa",
    covers: ["mensa-closure"],
    args: [
      "--mensa",
      "break",
      ...MENSA,
      ...expect("Geschlossen bis Mi 18.11., wieder Do 19.11. um 11:30", "Donnerstag, 19. November"),
    ],
  },
  {
    // The sheet while the send takes its 3 s.
    id: "scenario-mail-slow",
    area: "postfach",
    covers: ["postfach-send"],
    args: ["--mail", "slow", ...MAIL, "--route", "/mail-neu", ...SEND, ...aria('button "Sendet …" [disabled]')],
  },
  {
    // Sent without the copy: the toast, and Gesendet without the mail.
    id: "scenario-mail-no-copy",
    area: "postfach",
    covers: ["postfach-send"],
    args: [
      "--mail",
      "no-copy",
      ...MAIL,
      "--route",
      "/postfach",
      ...tap("Neue Mail"),
      ...SEND,
      ...expect("Gesendet. Die Kopie unter Gesendet fehlt."),
      ...tap("Gesendet"),
      ...expect("Re: Tutorium B180"),
      "--expect-not",
      "Betreff Test",
    ],
  },
  {
    id: "scenario-mail-fails",
    area: "postfach",
    covers: ["postfach-send-problem"],
    args: [
      "--mail",
      "fails",
      ...MAIL,
      "--route",
      "/mail-neu",
      ...SEND,
      ...expect("Die Mail ist nicht verschickt: Der Mailserver hat sie abgelehnt"),
      "--expect-not",
      "554",
      ...aria('button "Senden"'),
    ],
  },
  {
    id: "scenario-mail-empty",
    area: "postfach",
    covers: ["postfach-empty"],
    args: [
      "--mail",
      "empty",
      ...MAIL,
      "--route",
      "/postfach",
      ...expect("Keine Mails im Eingang."),
      ...tap("Gesendet"),
      ...expect("Noch keine gesendeten Mails."),
      ...tap("Entwürfe"),
      ...expect("Keine Entwürfe."),
    ],
  },
  {
    // A mail without a sender, and its mailto link opening a new mail to that address.
    id: "scenario-mail-edge",
    area: "postfach",
    covers: ["postfach-links", "postfach-empty"],
    args: [
      "--mail",
      "edge",
      ...MAIL,
      "--route",
      "/postfach",
      ...expect("Unbekannter Absender"),
      ...tap("Unbekannter Absender"),
      ...expect("Rückfragen zur Hausarbeit"),
      "--role",
      "link",
      ...tap("sekretariat"),
      ...aria('textbox "An": sekretariat@wiwi.example.org'),
    ],
  },
];
