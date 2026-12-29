/** Journey definitions (Postfach: what stands on a mail's own page, its conversation, person, picture and links) for scripts/journeys.mjs. */
import { aria, expect, IPHONE, monday, tap } from "../journeys-args.mjs";

const at = (route, ...viewport) => [...monday("10:00"), ...viewport, "--route", route];
const PHONE = at("/postfach", ...IPHONE);
const not = (...texts) => texts.flatMap((text) => ["--expect-not", text]);
const exact = (...labels) => labels.flatMap((label) => ["--tap-exact", label]);
const type = (field, text) => ["--field", field, "--type", text];

const LENA = "Tutorium B180 fällt am Freitag aus";
const LIBRARY = "Leihfrist endet in 3 Tagen";

export const postfachMailJourneys = [
  {
    // The answer to a mail stands under it, and answering marks it.
    id: "postfach-conversation",
    area: "postfach",
    covers: ["postfach-conversation", "postfach-answered", "postfach-turn"],
    args: [
      ...PHONE,
      ...tap(LENA),
      ...expect("UNTERHALTUNG", "danke für Bescheid"),
      ...tap("An Lena Muster"),
      ...aria('heading "Re: Tutorium B180 fällt am Freitag aus"'),
      ...exact("Zurück"),
      ...tap("Ältere Mail: Universitätsbibliothek"),
      ...aria(`heading "${LIBRARY}: 1 Medium"`),
      ...exact("Antworten"),
      ...type("Text", "Danke"),
      ...exact("Senden", "Zurück"),
      ...aria(`button "Universitätsbibliothek, ${LIBRARY}: 1 Medium, 12.11., beantwortet"`),
    ],
  },
  {
    // The first mail of a conversation shows nothing of the answer somebody else sent: it is looked for all the same.
    id: "postfach-conversation-first",
    area: "postfach",
    covers: ["postfach-conversation"],
    args: [
      "--mail",
      "edge",
      ...at("/postfach/109", ...IPHONE),
      ...expect("UNTERHALTUNG", "Das Sekretariat hat dienstags"),
      ...tap("Sekretariat Beispiel"),
      ...aria('heading "Sprechzeiten zur Hausarbeit"'),
    ],
  },
  {
    // Everything of one person: from an unread mail in the narrowed list, and from an answer reached through the conversation.
    id: "postfach-person",
    area: "postfach",
    covers: ["postfach-person", "postfach-search"],
    args: [
      ...PHONE,
      ...exact("Filtern", "Ungelesene"),
      ...tap("Prüfungsamt", "Absender: Prüfungsamt"),
      ...exact("Mails mit dieser Person suchen"),
      ...aria('heading "Postfach"', 'textbox "Eingang durchsuchen": pruefungsamt@wiwi.example.org'),
      ...expect("TREFFER"),
      ...not("Nur ungelesene Mails"),
      ...tap("Suche leeren", LENA, "An Lena Muster", "Absender: Alex Beispiel"),
      ...exact("Mails mit dieser Person suchen"),
      ...aria('heading "Postfach"', 'tab "Gesendet" [selected]'),
      ...expect("TREFFER"),
    ],
  },
  {
    // The picture inside the mail shows by itself; the mailto link opens a new mail with its subject and text.
    id: "postfach-picture",
    area: "postfach",
    covers: ["postfach-picture", "postfach-mailto"],
    args: [
      "--mail",
      "edge",
      ...at("/postfach/109", ...IPHONE),
      ...aria('button "Bild Notenverteilung.png"'),
      ...exact("sekretariat@wiwi.example.org"),
      ...aria(
        'textbox "An": sekretariat@wiwi.example.org',
        'textbox "Betreff": Hausarbeit B110',
        'textbox "Text": Guten Tag,',
      ),
    ],
  },
];
