/**
 * The journey suite's manifest (`web-journeys.mjs` runs it, `pnpm run journeys`): the main user journeys, each a
 * web-shot run with checks. `area` names an area in `.claude/skills/verify-app/areas.md` (e.g. `heute`), `covers` the
 * sub-features it proves, `args` web-shot's page options and steps as written on its command line (an array: no
 * shell quoting, no Git Bash path rewriting), always with --date and --time and at least one check.
 *
 * Write checks a student would read: titles and lines, not counts that the next central data update changes (prefer "Abgabe
 * Übungsblatt 4" to "Fristen 12") unless the count is the point. Never a toast as the only proof (4 s, a busy page eats it). Keep
 * --time at least 5 min from a boundary the screen shows ("jetzt bis 12:00"): the clock runs on. After a step that opens another
 * screen, check that screen before tapping on it: a tap finds the first visible match, which may still be on the old one.
 * A journey that fails because a change meant it to is updated in the same commit (`verify-app/SKILL.md`). The edge case's
 * journeys (`--demo edge`) are in `journeys-edge.mjs`, the finished student's (`--demo done`) in `journeys-done.mjs`, the
 * scenarios' (`--central`, `--mensa`, `--mail`) in `journeys-scenarios.mjs`, last in the suite.
 */
import { aria, expect, IPHONE, MENU, monday, next, tap } from "./journeys-args.mjs";
import { DONE_JOURNEYS } from "./journeys-done.mjs";
import { EDGE_JOURNEYS } from "./journeys-edge.mjs";
import { SCENARIO_JOURNEYS } from "./journeys-scenarios.mjs";

/** Links the page to the stand-in claude.ai through the sheet (every page load is a new install). */
const LINK_CLAUDE = ["--route", "/einstellungen/ki", ...tap("Assistenten verbinden"), "--tap-exact", "Claude", ...tap("Zustimmen und verbinden")];

export const JOURNEYS = [
  // Heute
  {
    id: "heute-core", area: "heute", covers: ["heute-head", "heute-glance", "heute-tiles", "heute-strip", "heute-lists"],
    args: [...monday("14:00"), ...IPHONE, ...expect("Guten Tag", "Montag, 16. November 2026", "3. FS · WS 2026/27", "Abgabe Übungsblatt 4", "Mi 18.11. · in 2 Tagen · 12:00", "Woche 6 / 16 · noch 82 Tage"), ...aria('tab "Fristen')],
  },
  {
    id: "heute-ipad", area: "heute", covers: ["heute-changes", "heute-new-docs", "heute-groups"],
    args: [...monday("14:00"), "--viewport", "ipad", ...expect("Guten Tag", "4 Änderungen", "7 neue Unterlagen", "Übungsgruppe fehlt")],
  },
  {
    id: "heute-session", area: "heute", covers: ["heute-week", "heute-session", "heute-session-actions"],
    args: [...monday("14:00"), ...IPHONE, ...expect("Fällt"), ...tap("Fällt"), ...expect("Dienstag, 17. November · morgen", "Zum Modul")],
  },
  {
    id: "heute-todo", area: "heute", covers: ["heute-todo"],
    args: [...monday("14:00"), ...IPHONE, ...tap("To-dos"), "--type", "Testaufgabe", ...tap("Hinzufügen"), ...aria('tab "To-dos 5"', 'checkbox "Testaufgabe erledigt"')],
  },
  {
    id: "heute-changes-page", area: "heute", covers: ["heute-changes-page"],
    args: [...monday("10:00"), ...IPHONE, "--route", "/aenderungen", ...expect("STUNDENPLAN", "Raum geändert"), "--expect-not", "Keine Änderungen."],
  },
  {
    id: "heute-exam-season", area: "heute", covers: ["heute-exam-season"],
    args: ["--date", "2027-02-08", "--time", "14:00", ...IPHONE, ...expect("PRÜFUNGSZEIT", "B290 Global Strategy", "HEUTE LERNEN")],
  },
  {
    id: "heute-vpn", area: "heute", covers: ["heute-vpn"],
    args: [...monday("14:00"), ...IPHONE, "--network", "outside", ...expect("nur mit eduVPN erreichbar", "Abgabe Übungsblatt 4"), ...aria('button "Aktualisieren"')],
  },
  // Termine, Prüfungen, Anmeldungen
  {
    id: "termine-day", area: "termine", covers: ["termine-month", "termine-day"],
    args: [...monday("10:00"), ...IPHONE, "--route", "/termine", ...expect("November 2026", "HEUTE · MO 16.11."), ...tap("Mi 18., 2"), ...expect("MI 18.11.", "Abgabe Übungsblatt 4")],
  },
  {
    id: "termine-done", area: "termine", covers: ["termine-open", "detail-head", "detail-done"],
    args: [...monday("10:00"), ...IPHONE, "--route", "/termine", ...expect("Abgabe Übungsblatt 4"), ...tap("Abgabe Übungsblatt 4, Mi"), ...expect("Frist · S100 Mathe"), ...tap("Erledigt"), ...expect("abgehakt, nicht mehr in Heute")],
  },
  {
    id: "pruefungen", area: "termine", covers: ["pruef-timeline", "pruef-period", "pruef-rows", "pruef-to-follow"],
    args: [...monday("10:00"), ...IPHONE, "--route", "/pruefungen", ...expect("B290 Global Strategy", "TERMIN FOLGT", "29.01. – 13.02. · in 74 Tagen")],
  },
  {
    id: "anmeldungen", area: "termine", covers: ["anm-phases", "anm-when"],
    args: [...monday("10:00"), ...IPHONE, "--route", "/anmeldungen", ...expect("FÜR DEIN STUDIUM · OFFEN", "Tutorial on Global Strategy läuft seit Mo 02.11. · bis Fr 04.12., 12:00 · in 18 Tagen")],
  },
  {
    // Without the Uni-Login: the first start skipped at its last step.
    id: "termine-lock", area: "termine", covers: ["termine-lock"],
    args: [...monday("14:00"), ...IPHONE, "--no-demo", ...tap("Los geht"), ...next(5), ...tap("Später"), ...expect("1. FS · WS 2026/27"), ...MENU, "--tap-exact", "Termine", ...expect("Abgaben aus ILIAS", "Mit deinem Uni-Login kommen die Abgabetermine deiner Kurse dazu."), ...aria('button "Uni-Login eintragen"')],
  },
  {
    // "+2" lets the tap through to its day: the press falls back to the middle of its box after the step's 10 s.
    id: "termine-more", area: "termine", covers: ["termine-more"],
    args: [...monday("10:00"), "--viewport", "ipad", "--route", "/termine", ...expect("November 2026"), ...tap("+2"), ...expect("DO 29.10."), ...aria('button "Do 29., 3 Termine" [pressed]')],
  },
  {
    id: "termine-new-time", area: "termine", covers: ["neu-time-error"],
    args: [...monday("10:00"), ...IPHONE, "--route", "/termine", ...tap("Neuer Termin"), "--type", "Testtermin m1", "--field", "Datum", "--type", "18.11.2026", ...tap("Uhrzeit"), "--field", "Um", "--type", "25:00", "--field", "Titel", "--type", "Testtermin m1", ...aria('textbox "Um": 10:00'), ...tap("Uhrzeit"), "--role", "tab", ...tap("Termin", "Uhrzeit"), "--field", "Bis", "--type", "08:00", ...expect("Das Ende liegt vor dem Anfang."), "--field", "Von", "--type", "18:00", "--field", "Bis", "--type", "19:15", "--expect-not", "Das Ende liegt vor dem Anfang.", ...tap("Hinzufügen"), ...expect("November 2026"), ...tap("Mi 18., "), ...expect("Testtermin m1 in 2 Tagen · 18:00–19:15")],
  },
  // Unterlagen
  {
    id: "unterlagen-new", area: "unterlagen", covers: ["unterlagen-new-list", "unterlagen-rows", "unterlagen-file-open"],
    args: [...monday("10:00"), ...IPHONE, "--route", "/unterlagen/neu", ...expect("6 neu · 1 neue Fassung · 5 Kurse"), ...tap("Reading List"), ...expect("# opened document: ", "5 neu · 1 neue Fassung · 5 Kurse")],
  },
  {
    // The file chooser gets an invented file from `scripts/journeys-files/`; the web's in-memory folder takes it.
    // "Datei hinzufügen" is in the module page's ⋯, the own files one row that opens their page (module page declutter, 30.11.).
    id: "unterlagen-own-file", area: "unterlagen", covers: ["unterlagen-own-files"],
    args: [...monday("14:00"), ...IPHONE, "--route", "/studium/B180", "--expect-aria-not", "Probeklausur-B180", "--tap-exact", "Mehr", ...aria('button "Datei hinzufügen"'), "--files", "scripts/journeys-files/Probeklausur-B180.txt", ...tap("Datei hinzufügen"), ...expect("Eigene Dateien"), ...tap("Eigene Dateien"), ...aria('button "Probeklausur-B180 TXT"'), ...tap("Probeklausur-B180"), ...expect("# opened document: Probeklausur-B180.txt")],
  },
  {
    // The module page's Unterlagen as ILIAS's tree (Philip, 06.12.): what is new tinted in place, its folders closed until tapped
    // (Philip, 14.12.), so "Alle … neuen Unterlagen" leads.
    id: "unterlagen-tree", area: "unterlagen", covers: ["unterlagen-tree", "unterlagen-tree-news", "unterlagen-coursepage"],
    args: [...monday("10:00"), ...IPHONE, "--route", "/studium/S100", ...expect("Text geändert · Mo 16.11.", "Alle 2 neuen Unterlagen"), "--expect-not", "Neu und geändert", "--expect-not", "Folien Kapitel 3 – Optimierung univariater Funktionen", ...tap("Vorlesungsfolien, Ordner, aufklappen"), ...expect("Folien Kapitel 3 – Optimierung univariater Funktionen"), ...tap("Sitzungen, 6 Sitzungen, aufklappen"), ...expect("Alle 6 Sitzungen"), ...tap("Sitzung 6 · Optimierung univariater Funktionen, Ordner, aufklappen"), ...expect("Folien Sitzung 6"), ...tap("Kursseite, Text geändert"), ...expect("Willkommen! Folien, Übungsblätter und Altklausuren finden Sie hier.")],
  },
  {
    // 28 new files: every folder stays closed and tinted with "n neu", "Alle 28 neuen Unterlagen" leads (Philip, 14.12.).
    id: "unterlagen-many-new", area: "unterlagen", covers: ["unterlagen-tree-news"],
    args: ["--demo", "large", "--date", "2026-11-30", "--time", "09:00", ...IPHONE, "--route", "/studium/S110", ...aria('tab "Unterlagen, 28 neu" [selected]'), ...expect("11 neu · 29 Unterlagen"), "--expect-not", "Übungsblatt 07", ...tap("Alle 28 neuen Unterlagen"), ...expect("28 neu")],
  },
  // Studium
  {
    id: "studium-overview", area: "studium", covers: ["studium-head", "studium-journey", "studium-balance"],
    args: [...monday("14:00"), ...IPHONE, "--route", "/studium", ...expect("Tag 412", "Prognose: 8 Semester", "51 / 180 · 111 geplant")],
  },
  {
    // The Unterlagen's count is in the page's ⋯ sheet, not in its head (module page declutter, 30.11.). In one column the page
    // opens on Unterlagen, Überblick one tap away (Philip, 06.12.).
    id: "studium-module", area: "studium", covers: ["studium-module-head", "studium-module-parts", "studium-module-menu", "studium-module-files"],
    args: [...monday("10:00"), ...IPHONE, "--route", "/studium/S100", ...expect("S100", "Prüfung in 84 Tagen"), ...aria('tab "Unterlagen, 4 neu" [selected]'), ...tap("Überblick"), ...expect("Als Nächstes", "Modulinfo"), "--tap-exact", "Mehr", ...expect("20 Unterlagen · Aktualisiert 10:00"), ...aria('button "Unterlagen auswählen"')],
  },
  {
    id: "studium-search", area: "studium", covers: ["studium-search", "studium-search-open"],
    args: [...monday("14:00"), ...IPHONE, "--route", "/studium/suche", "--type", "Makro", ...expect("2 MODULE", "E130 Makro I", "E230 Makro II"), ...tap("E130 Makro"), ...expect("Note 1,3")],
  },
  // Lernplan, Karteikarten
  {
    id: "lernplan", area: "lernplan", covers: ["lp-bars", "lp-head", "lp-today", "lp-tick"],
    args: [...monday("15:00"), ...IPHONE, "--route", "/lernplan", ...expect("Grün ist verstanden.", "1 Kapitel überfällig", "13 Karten für heute"), "--role", "checkbox", ...tap("Abhaken"), ...expect("1 Std. 50 Min. geschafft")],
  },
  {
    id: "karten-session", area: "lernplan", covers: ["kk-head", "kk-learn-all", "sitzung-card", "sitzung-rate"],
    args: [...monday("15:00"), ...IPHONE, "--route", "/karteikarten", ...expect("Lernen · 13 Karten"), ...tap("Lernen · 13"), ...expect("0 / 13"), ...tap("Antwort zeigen", "Einfach, wieder"), ...expect("1 / 13")],
  },
  {
    // The demo's S100 deck has 7 learnt cards: one forgotten goes back to Lernen, the six known ones stay learnt.
    id: "karten-check", area: "lernplan", covers: ["kk-check"],
    args: [...monday("15:00"), ...IPHONE, "--route", "/karteikarten", ...expect("7 Karten gelernt"), "--expect-not", "Prüft, ob du sie noch weißt.", ...tap("Gelerntes abfragen"), ...expect("Abfragen · 0 / 7"), ...tap("Antwort zeigen", "Vergessen"), ...Array.from({ length: 6 }, () => tap("Antwort zeigen", "Gewusst")).flat(), ...expect("Abfrage fertig.", "7 Karten abgefragt · 1 vergessen, wieder bei Lernen"), ...tap("Schließen"), ...expect("6 Karten gelernt · heute alle abgefragt", "1 lernen")],
  },
  {
    // The plan states' claude.ai was connected before this code, so the guide stays on its steps and the sheet closes with
    // "Abbrechen" ("Fertig" only once an assistant connects with the code); the device is linked either way.
    id: "lernplan-assistant", area: "lernplan", covers: ["lp-assistant-line"],
    args: [...monday("10:00"), ...IPHONE, "--connector", "plan", ...LINK_CLAUDE, ...expect("Öffne Claude"), ...tap("Abbrechen"), ...MENU, "--tap-exact", "Lernplan", ...expect("Von deinem Assistenten (claude.ai): 3 Kapitel abgehakt"), ...aria('button "Rückgängig"')],
  },
  {
    // Planned before the lecture, S100's later chapters hang on lecture dates that are only estimated.
    id: "lernplan-estimated", area: "lernplan", covers: ["modul-flags"],
    args: [...monday("14:00"), ...IPHONE, "--route", "/lernplan", ...tap("Einstellungen des Lernplans"), "--role", "switch", ...tap("Vor der Vorlesung", "Fertig"), ...expect("13 Karten für heute"), ...tap("S100 Mathe"), ...expect("3 Optimierung von univariaten Funktionen 1 Std. 15 Min. · geschätzt", "4 Multivariate Funktionen 1 Std. · geschätzt")],
  },
  {
    // The deck's 12 cards and the 2 of an invented card file from `scripts/journeys-files/`.
    id: "karten-import-file", area: "lernplan", covers: ["import-files"],
    args: [...monday("14:00"), ...IPHONE, "--route", "/import?deck=demo-deck-b180", "--files", "scripts/journeys-files/b180-karten.txt", ...tap("Aus Dateien"), ...expect("b180-karten.txt", "2 neu · 0 aktualisiert · 0 unverändert"), ...tap("Übernehmen"), "--link", "/karteikarten/demo-deck-b180", ...expect("14 Karten", "Was ist ein Buchungssatz?")],
  },
  // Postfach
  {
    id: "postfach", area: "postfach", covers: ["postfach-tabs", "postfach-rows", "postfach-open"],
    args: [...monday("10:00"), ...IPHONE, "--route", "/postfach", ...expect("Prüfungsamt"), ...tap("Prüfungsamt"), ...expect("Prüfungsanmeldung: Fristen und Hinweise für dieses Semester"), ...aria('button "Weiterleiten"')],
  },
  {
    id: "postfach-send", area: "postfach", covers: ["postfach-compose", "postfach-send"],
    args: [...monday("10:00"), ...IPHONE, "--route", "/postfach", ...tap("Neue Mail"), "--field", "An", "--type", "anna@example.org", "--field", "Betreff", "--type", "Betreff Test", "--field", "Text", "--type", "Hallo Anna", ...tap("Senden"), "--expect-aria-not", 'button "Senden"', ...tap("Gesendet"), ...expect("An anna@example.org", "Betreff Test")],
  },
  {
    // The file chooser gets a file of this repo, read from the repo's root.
    id: "postfach-attach", area: "postfach", covers: ["postfach-attachment-add"],
    args: [...monday("10:00"), ...IPHONE, "--route", "/postfach", ...tap("Neue Mail"), ...aria('button "Anhang hinzufügen"'), "--files", "scripts/README.md", ...tap("Anhang hinzufügen"), ...aria('button "README.md entfernen"')],
  },
  // Kontakte, Mensa
  {
    id: "kontakte", area: "kontakte", covers: ["kontakte-order", "kontakte-rows", "kontakte-row-open"],
    args: [...monday("10:30"), ...IPHONE, "--route", "/kontakte", ...expect("jetzt bis 12:00", "heute ab 20:15"), ...tap("Studienfachberatung"), ...expect("Di, Mi 10:00–12:00")],
  },
  {
    id: "kontakte-mail", area: "kontakte", covers: ["kontakte-links"],
    args: [...monday("10:30"), ...IPHONE, "--route", "/kontakte", ...tap("Prüfungsamt"), ...tap("E-Mail an Rainer Bauer"), ...expect("# opened: mailto:rainer.bauer@uni-tuebingen.de")],
  },
  {
    id: "mensa", area: "mensa", covers: ["mensa-head", "mensa-hours", "mensa-meal", "mensa-canteen"],
    args: [...monday("12:10"), ...IPHONE, "--route", "/mensa", ...expect("Geöffnet bis 14:00", "Linsen-Dal mit Basmatireis"), ...tap("Mensa Morgenstelle", "Mensa Wilhelmstraße"), ...expect("Kichererbsen-Curry, Couscous")],
  },
  {
    // The fetch gives up after 15 s of the app's clock.
    id: "mensa-offline", area: "mensa", covers: ["mensa-offline"],
    args: [...monday("12:10"), ...IPHONE, "--route", "/mensa", "--network", "offline", "--clock", "16000", ...expect("Keine Verbindung", "Den Speiseplan konnte die App nicht laden."), ...aria('button "Aktualisieren"')],
  },
  // Einstellungen
  {
    id: "einstellungen", area: "einstellungen", covers: ["einst-list"],
    args: [...monday("14:00"), ...IPHONE, "--route", "/einstellungen", ...aria('button "Uni-Login Verbunden"', 'button "KI-Assistenten Aus"')],
  },
  {
    id: "einstellungen-privacy", area: "einstellungen", covers: ["einst-about", "einst-privacy"],
    args: [...monday("14:00"), ...IPHONE, "--route", "/einstellungen/ueber", ...tap("Datenschutz"), ...expect("# opened: https://studium-autopilot.github.io/datenschutz/")],
  },
  {
    // The stand-in's claude.ai connects 4 s after the code, which replaces the guide: the journey checks what lasts, the alert
    // and the connection, not the guide's lines (a busy page shows them for less than a step's 0.8 s).
    id: "ki-connect", area: "einstellungen", covers: ["einst-ki", "einst-ki-sheet", "einst-ki-alert"],
    args: [...monday("10:00"), ...IPHONE, ...LINK_CLAUDE, ...aria('alertdialog "Neue Verbindung: claude.ai"'), "--tap-exact", "Ja", ...expect("Verbunden", "claude.ai"), "--expect-aria-not", "alertdialog"],
  },
  {
    // "Fehlt etwas?" sends the student's own programme unless they leave it out: it and "Nicht mitsenden" stay in sight while
    // they search for another.
    id: "wunsch-own-programme", area: "einstellungen", covers: ["einst-wunsch-programme"],
    args: [...monday("14:00"), ...IPHONE, "--route", "/wunsch?kind=feature", ...aria('button "B.Sc. Economics and Business Administration" [pressed]'), "--field", "Studiengang suchen", "--type", "Ozeanographie", ...expect("passt zu „Ozeanographie“"), ...aria('button "B.Sc. Economics and Business Administration" [pressed]'), ...tap("Nicht mitsenden"), "--expect-aria-not", 'button "B.Sc. Economics and Business Administration"'],
  },
  {
    // Without the demo (the relay never runs in it); right after Einrichten the sheet shows the code at once.
    id: "relay-setup", area: "einstellungen", covers: ["einst-relay"],
    args: [...monday("14:00"), ...IPHONE, "--no-demo", "--relay", "empty", ...tap("Los geht"), ...next(5), ...tap("Später", "Seiten und Einstellungen"), "--tap-exact", "Einstellungen", ...tap("Unterlagen und Daten", "Über unseren Server abgleichen"), "--scroll", "4000", ...tap("Zustimmen und einrichten"), "--wait", "2500", ...expect("Gültig bis 14:10 · nur einmal gültig", "Wartet auf dein anderes Gerät"), ...aria('button "Neuer Code"')],
  },
  // Erster Start
  {
    id: "einrichtung", area: "einrichtung", covers: ["einr-welcome", "einr-programme", "einr-finish"],
    args: [...monday("14:00"), ...IPHONE, "--no-demo", ...expect("Studium Autopilot"), ...tap("Los geht"), ...expect("Was studierst du?"), ...next(5), ...expect("Mit der Uni verbinden"), ...tap("Später"), ...expect("1. FS · WS 2026/27", "Keine Lehrveranstaltungen")],
  },
  {
    id: "einrichtung-demo-login", area: "einrichtung", covers: ["einr-login"],
    args: [...monday("14:00"), ...IPHONE, "--no-demo", ...tap("Los geht"), ...next(5), ...expect("Mit der Uni verbinden"), "--field", "Benutzername", "--type", "demo", "--field", "Passwort", "--type", "x", "--tap-exact", "Verbinden", ...expect("Guten Tag", "Abgabe Übungsblatt 4")],
  },
  {
    // "Mein Studiengang fehlt": the programme comes from the university's list, never typed, and Weiter waits for the pick. A
    // search after the pick leaves it picked and in sight. The web harness has no "Fehlt etwas?" receiver, so going on sends
    // nothing.
    id: "einrichtung-missing-programme", area: "einrichtung", covers: ["einr-missing-programme"],
    args: [...monday("14:00"), ...IPHONE, "--no-demo", ...tap("Los geht", "Mein Studiengang fehlt"), ...aria('button "Weiter" [disabled]'), "--field", "Studiengang suchen", "--type", "schulpsych", "--tap-exact", "M.Sc. Schulpsychologie", ...aria('button "M.Sc. Schulpsychologie" [pressed]'), "--field", "Studiengang suchen", "--type", "Ozeanographie", ...expect("passt zu „Ozeanographie“"), ...aria('button "M.Sc. Schulpsychologie" [pressed]'), "--expect-aria-not", 'button "Weiter" [disabled]', ...next(), ...expect("Wann hast du angefangen?")],
  },
  {
    // A programme the app has, found under "Mein Studiengang fehlt", picks its programme as the row above would: the row's tab
    // opens with it picked, and "Mein Studiengang fehlt" lets go.
    id: "einrichtung-missing-programme-in-app", area: "einrichtung", covers: ["einr-missing-programme"],
    args: [...monday("14:00"), ...IPHONE, "--no-demo", ...tap("Los geht", "Mein Studiengang fehlt"), "--field", "Studiengang suchen", "--type", "economics", ...expect("Schon in der App"), "--tap-exact", "M.Sc. European Economics", ...aria('tab "Master" [selected]', 'button "M.Sc. European Economics" [pressed]'), "--expect-aria-not", 'button "Mein Studiengang fehlt" [pressed]', ...next(), ...expect("Wann hast du angefangen?")],
  },
  // Navigation
  {
    id: "nav", area: "navigation", covers: ["nav-list", "nav-active"],
    args: [...monday("14:00"), ...IPHONE, "--route", "/mensa", ...MENU, ...aria('button "Mensa" [pressed]'), "--tap-exact", "Einstellungen", ...aria('heading "Einstellungen"')],
  },
  {
    id: "nav-modules", area: "navigation", covers: ["nav-modules"],
    args: [...monday("14:00"), ...IPHONE, "--route", "/studium/B180", ...MENU, ...tap("Module"), ...aria('button "Module 6" [expanded]', 'button "B180 Jahresabschluss" [pressed]')],
  },
  // Widgets
  {
    id: "widgets-week", area: "widgets", covers: ["wid-debug-route"],
    args: [...monday("10:30"), ...IPHONE, "--route", "/debug-widgets?part=week", ...expect("KW 47")],
  },
  {
    // Heute's medium widget on a Thursday of five sessions: three rows, "+ 2 weitere", then its deadline line.
    id: "widgets-today", area: "widgets", covers: ["wid-debug-route"],
    args: ["--date", "2026-11-19", "--time", "08:00", ...IPHONE, "--route", "/debug-widgets?part=widgets", ...expect("Heute + 2 weitere 08:00–10:00 HS 21", "Global Strategy · Vorlesung Nächste Frist Mathe Sa 21.11. in 2 Tagen · 12:00")],
  },
  // Component library gallery (debug/screenshot builds only)
  {
    id: "ui-gallery", area: "komponenten", covers: ["ui-tokens", "ui-primitives", "ui-rows", "ui-chrome", "ui-charts"],
    args: [
      ...monday("14:00"), ...IPHONE, "--route", "/debug-ui",
      ...expect("Komponenten", "Obsidian · Hell · iPhone · Standard", "FARBPALETTE", "SCHALTFLÄCHEN", "DENSEROW", "SHEETS, DIALOGE & TOAST"),
      ...tap("Cobalt"), ...expect("Cobalt · Hell · iPhone · Standard"), ...aria('tab "Cobalt" [selected]'),
      "--role", "radio", ...tap("Bausteine"), ...expect("SCHALTFLÄCHEN"), "--expect-not", "FARBPALETTE",
      ...tap("Speichern"), ...expect("1 Klick"),
      "--tap-exact", "Mehr", ...expect("3 Punkte"),
      ...tap("Kopieren"), ...expect("# copied: SA-DEMO-42", "Kopiert"),
      "--field", "In Galerie suchen", "--type", "Mikro", ...expect("Suche: Mikro"),
      ...tap("Suche leeren"), ...expect("Keine Suche aktiv."),
      "--role", "checkbox", ...tap("Wahl"), ...aria('checkbox "Wahl" [checked]'),
      "--role", "radio", ...tap("Zeilen"), ...expect("DENSEROW", "Abgabe Übungsblatt 4"),
      "--role", "checkbox", ...tap("Kapitel abhaken"), ...aria('checkbox "Kapitel abhaken" [checked]'), ...expect("erledigt"),
      "--role", "radio", ...tap("Chrome & Diagramme"), ...expect("SHEETS, DIALOGE & TOAST", "54 Karten in 7 Tagen"),
      ...tap("Sheet öffnen"), ...expect("Dieses Sheet prüft Modal, SheetBar und Tastatur-Abstand isoliert."),
      "--tap-exact", "Fertig", "--expect-not", "Dieses Sheet prüft Modal, SheetBar und Tastatur-Abstand isoliert.",
      ...tap("Auswahl-Dialog"), ...aria('dialog "Beispiel-Auswahl"'), "--tap-exact", "Öffnen", ...expect("Auswahl: Öffnen"),
      ...tap("Eingabe-Dialog"), ...aria('alertdialog "Stapel umbenennen"'), "--tap-exact", "Sichern", ...expect("Eingabe: Mikro II"),
      ...tap("Toast zeigen"), ...expect("Toast gezeigt"),
    ],
  },
  ...EDGE_JOURNEYS,
  ...DONE_JOURNEYS,
  ...SCENARIO_JOURNEYS,
];

/**
 * Fast PR smoke subset (`web-journeys.mjs --smoke`, `pnpm run journeys:smoke`): one or two representative journeys per area,
 * covering both phone and iPad viewports, onboarding without demo, menu navigation and every major screen in ~30–60 s.
 */
export const SMOKE_JOURNEYS = [
  "heute-core",
  "heute-ipad",
  "termine-day",
  "pruefungen",
  "unterlagen-tree",
  "studium-overview",
  "lernplan",
  "karten-session",
  "postfach",
  "kontakte",
  "mensa",
  "einstellungen",
  "einrichtung-demo-login",
  "nav",
  "widgets-today",
  "ui-gallery",
];

/** Areas of the feature table without a journey, and why. */
export const UNCOVERED = {
  notifications: "system notifications, never delivered on web; the rows in Einstellungen are einstellungen's, the logic is unit-tested",
};
