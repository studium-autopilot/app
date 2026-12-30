/** What waits behind ≡'s rows: new files at the modules, cards due, unread mails. */
import { aria, expect, MENU, tap } from "../journeys-args.mjs";
import { journey, row } from "./navigation.mjs";

export const navigationCountJourneys = [
  // New files stand at their module, said in words, and leave ≡ once they are marked read.
  journey(
    "nav-counts",
    ["nav-counts"],
    [
      ...MENU,
      ...aria('button "Module 6, neue Dateien"'),
      ...tap("Module"),
      ...aria('button "Module 6" [expanded]'),
      ...aria('button "S100 Mathe, 2 neue Dateien": S100 Mathe 2'),
      ...row("B180 Jahresabschluss, 1 neue Datei"),
      ...tap("1 neue Unterlage", "Alle als gelesen markieren"),
      ...MENU,
      ...aria('button "B180 Jahresabschluss"', 'button "S100 Mathe, 2 neue Dateien"'),
    ],
  ),
  // The cards due stand at Karteikarten, as many as Heute's tile and the page say.
  journey(
    "nav-counts-cards",
    ["nav-counts"],
    [
      ...aria('noch nichts abgehakt · 13 Karten"'),
      ...MENU,
      ...row("Karteikarten, 13 Karten fällig"),
      ...aria('heading "Karteikarten"'),
      ...expect("13 Karten"),
      ...MENU,
      ...aria('button "Karteikarten, 13 Karten fällig" [pressed]: Karteikarten 13'),
    ],
  ),
  // The mailbox says how many mails are unread; reading one makes it one fewer in ≡.
  journey(
    "nav-counts-mail",
    ["nav-counts"],
    [
      "--route",
      "/postfach",
      ...aria('tab "Eingang, 3 neu"'),
      ...MENU,
      ...aria('button "Postfach, 3 ungelesene Mails" [pressed]'),
      ...row("Postfach, 3 ungelesene Mails"),
      ...tap("Neue Datei in S100 Mathematik"),
      ...expect("Übungsblatt 5"),
      ...MENU,
      ...aria('button "Postfach, 2 ungelesene Mails" [pressed]'),
    ],
  ),
];
