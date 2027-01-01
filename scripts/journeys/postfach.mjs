/** Journey definitions (Postfach: search, delete, unread, side by side, what fails; more in postfachMore.mjs) for scripts/journeys.mjs. */
import { aria, expect, IPHONE, monday, tap } from "../journeys-args.mjs";

const MONDAY = monday("10:00");
const at = (route, ...viewport) => [...MONDAY, ...viewport, "--route", route];
const PHONE = at("/postfach", ...IPHONE);
const not = (...texts) => texts.flatMap((text) => ["--expect-not", text]);
const search = (text) => ["--field", "Eingang durchsuchen", "--type", text];

const ILIAS_MAIL = "Neue Datei in S100 Mathematik";
const EXAM_ROW =
  "Prüfungsamt Wirtschaftswissenschaft, Prüfungsanmeldung: Fristen und Hinweise für dieses Semester, gestern";
/** Opens the ILIAS mail and deletes it. */
const DELETE = [...tap(ILIAS_MAIL), ...expect("Übungsblatt 5"), "--tap-exact", "Löschen"];
const SEND = [
  ...aria('button "Senden" [disabled]'),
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

export const postfachJourneys = [
  {
    id: "postfach",
    area: "postfach",
    covers: ["postfach-tabs", "postfach-rows", "postfach-open"],
    args: [
      ...monday("10:00"),
      ...IPHONE,
      "--route",
      "/postfach",
      ...expect("Prüfungsamt"),
      ...tap("Prüfungsamt"),
      ...expect("Prüfungsanmeldung: Fristen und Hinweise für dieses Semester"),
      ...aria('button "Antworten"', 'button "Löschen"'),
      ...tap("Mehr"),
      ...expect("Weiterleiten"),
    ],
  },
  {
    id: "postfach-send",
    area: "postfach",
    covers: ["postfach-compose", "postfach-send"],
    args: [
      ...monday("10:00"),
      ...IPHONE,
      "--route",
      "/postfach",
      ...tap("Neue Mail"),
      "--field",
      "An",
      "--type",
      "anna@example.org",
      "--field",
      "Betreff",
      "--type",
      "Betreff Test",
      "--field",
      "Text",
      "--type",
      "Hallo Anna",
      ...tap("Senden"),
      "--expect-aria-not",
      'button "Senden"',
      ...tap("Gesendet"),
      ...expect("An anna@example.org", "Betreff Test"),
    ],
  },
  {
    // The file chooser gets a file of this repo, read from the repo's root.
    id: "postfach-attach",
    area: "postfach",
    covers: ["postfach-attachment-add"],
    args: [
      ...monday("10:00"),
      ...IPHONE,
      "--route",
      "/postfach",
      ...tap("Neue Mail"),
      ...aria('button "Anhang hinzufügen"'),
      "--files",
      "README.md",
      ...tap("Anhang hinzufügen"),
      ...aria('button "README.md entfernen"'),
    ],
  },
  {
    // Found in a mail's text, which the list doesn't show, and by its sender; then a word no mail holds.
    id: "postfach-search",
    area: "postfach",
    covers: ["postfach-search"],
    args: [
      ...PHONE,
      ...search("ilias"),
      ...expect("2 TREFFER", "Wartungsarbeiten am Samstag"),
      ...not("Tutorium B180"),
      ...search("Hausboot"),
      ...expect("Keine Mail mit „Hausboot“ gefunden."),
      ...tap("Suche leeren"),
      ...expect("Tutorium B180"),
    ],
  },
  {
    // The mail leaves the list, and "Rückgängig" brings it back to its place, read as it was.
    id: "postfach-delete",
    area: "postfach",
    covers: ["postfach-delete", "postfach-take-back"],
    args: [
      ...PHONE,
      ...DELETE,
      ...expect("In den Papierkorb verschoben."),
      ...aria('tab "Eingang, 2 neu"'),
      ...not(ILIAS_MAIL),
      ...tap("Rückgängig"),
      ...expect(ILIAS_MAIL),
      ...aria('tab "Eingang, 2 neu"'),
    ],
  },
  {
    id: "postfach-unread",
    area: "postfach",
    covers: ["postfach-unread", "postfach-flag"],
    args: [
      ...PHONE,
      ...tap("Prüfungsamt"),
      ...expect("Liebe Studierende"),
      ...tap("Mehr", "Markierung entfernen"),
      ...not("markiert"),
      ...tap("Zurück"),
      ...aria(`button "${EXAM_ROW}, Anhang"`),
      ...tap("Prüfungsamt"),
      ...tap("Mehr", "Als ungelesen markieren"),
      ...aria(`button "Ungelesen, ${EXAM_ROW}, Anhang"`),
    ],
  },
  {
    // Side by side, turned, in a narrow window with the mail alone and the way back, and wide again.
    id: "postfach-ipad",
    area: "postfach",
    covers: ["postfach-split"],
    args: [
      ...at("/postfach", "--viewport", "ipad"),
      ...expect("Wähle links eine Mail aus."),
      ...tap("Prüfungsamt"),
      ...expect("Liebe Studierende", "Tutorium B180"),
      ...aria(`button "${EXAM_ROW}, markiert, Anhang" [pressed]`),
      "--expect-aria-not",
      'button "Zurück"',
      "--resize",
      "ipad-portrait",
      ...expect("Liebe Studierende", "Tutorium B180"),
      "--resize",
      "ipad-narrow",
      // The mail alone: the row under it is only named by the way on to it.
      ...expect("Liebe Studierende"),
      "--expect-aria-not",
      'button "Lena Muster, Tutorium B180',
      "--resize",
      "ipad",
      ...expect("Liebe Studierende", "Tutorium B180"),
      "--resize",
      "ipad-narrow",
      ...tap("Zurück"),
      ...expect("Tutorium B180"),
      "--expect-aria-not",
      `heading "Prüfungsanmeldung`,
    ],
  },
  {
    // Flagged from the list's menu, the mail open beside it says so too.
    id: "postfach-flag-beside",
    area: "postfach",
    covers: ["postfach-split"],
    args: [
      ...at("/postfach", "--viewport", "ipad"),
      ...tap(ILIAS_MAIL),
      ...expect("Übungsblatt 5"),
      "--long-press",
      ILIAS_MAIL,
      "--tap-exact",
      "Markieren",
      "--shot",
      "flagged",
      // In the mail's own head, after its recipients.
      ...aria("alex.beispiel@student.example.org> markiert"),
    ],
  },
  {
    // The Windows app's window: the same two columns; the mail beside the list closes when it is deleted.
    id: "postfach-desktop",
    area: "postfach",
    covers: ["postfach-split", "postfach-delete"],
    args: [
      "--desktop",
      ...at("/postfach", "--viewport", "ipad"),
      ...DELETE,
      ...expect("Wähle links eine Mail aus.", "Tutorium B180"),
      ...not(ILIAS_MAIL),
    ],
  },
  {
    // 500 mails: a search finds more than a page holds, and "Ältere laden" brings the next ones.
    id: "scenario-mail-many",
    area: "postfach",
    covers: ["postfach-search"],
    args: [
      "--mail",
      "many",
      ...PHONE,
      ...search("Lerngruppe"),
      ...expect("123 TREFFER", "Treffen 490"),
      ...not("Treffen 290"),
      ...tap("Ältere laden"),
      ...expect("Treffen 290"),
    ],
  },
  {
    // Without a network a delete gives the mail back, and the search says it saw only the loaded mails.
    id: "scenario-mail-offline",
    area: "postfach",
    covers: ["postfach-delete", "postfach-search", "postfach-send-problem"],
    args: [
      "--mail",
      "offline",
      ...PHONE,
      ...DELETE,
      ...expect("Nicht gelöscht. Der Mailserver der Uni ist gerade nicht erreichbar.", ILIAS_MAIL),
      ...search("tutorium"),
      ...expect("Durchsucht sind nur die geladenen Mails", "1 TREFFER"),
      ...tap("Neue Mail"),
      ...SEND,
      ...expect("Die Mail ist nicht verschickt: Der Mailserver ist nicht erreichbar."),
    ],
  },
  {
    // The connection goes in the middle of a delete: nobody knows, so the mail stays listed and the app says so.
    id: "scenario-mail-lost",
    area: "postfach",
    covers: ["postfach-delete"],
    args: [
      "--mail",
      "lost",
      ...PHONE,
      ...DELETE,
      ...expect("Die Verbindung ist beim Löschen abgebrochen."),
      // The list asks the server at once what became of the mail: it had been moved.
      ...not(ILIAS_MAIL),
    ],
  },
  {
    // Another device deleted the mail first.
    id: "scenario-mail-gone",
    area: "postfach",
    covers: ["postfach-delete"],
    args: [
      "--mail",
      "gone",
      ...PHONE,
      ...DELETE,
      ...expect("Diese Mail war schon nicht mehr im Postfach.", "Tutorium B180"),
    ],
  },
  {
    id: "scenario-mail-no-trash",
    area: "postfach",
    covers: ["postfach-delete"],
    args: [
      "--mail",
      "no-trash",
      ...PHONE,
      ...DELETE,
      ...expect("Nicht gelöscht. Der Mailserver nennt keinen Papierkorb", ILIAS_MAIL),
    ],
  },
  {
    id: "scenario-mail-wrong-recipient",
    area: "postfach",
    covers: ["postfach-send-problem"],
    args: [
      "--mail",
      "wrong-recipient",
      ...at("/mail-neu", ...IPHONE),
      ...SEND,
      ...expect("Der Mailserver nimmt die Adresse anna@example.org nicht an."),
      ...aria('button "Senden"', 'textbox "Betreff": Betreff Test'),
    ],
  },
  {
    id: "scenario-mail-too-large",
    area: "postfach",
    covers: ["postfach-send-problem"],
    args: [
      "--mail",
      "too-large",
      ...at("/mail-neu", ...IPHONE),
      ...SEND,
      ...expect("Sie ist dem Mailserver zu groß. Entferne einen Anhang und sende sie noch einmal."),
    ],
  },
];
