/** The catalog's study screens (`screens.mjs`): Heute, dates, documents, Studium, learning, Postfach and campus. */
import { aria, expect, tap } from "./journeys-args.mjs";

const screen = (id, area, what, ...args) => ({ id, area, what, args });
const route = (path) => ["--route", path];

export const STUDY_SCREENS = [
  // Heute
  screen("heute", "heute", "Heute", ...route("/")),
  screen("heute-nachmittag", "heute", "Heute in the afternoon (a cancelled lecture, the day's rest)", "--time", "14:00"),
  screen("menue", "navigation", "≡: pages, modules and Einstellungen", ...tap("Seiten und Einstellungen"), ...expect("Einstellungen")),
  screen("aenderungen", "heute", "Änderungen: what the last refreshes changed", ...route("/aenderungen")),
  screen("sitzung", "heute", "A session's sheet (from Heute's week)", "--time", "14:00", ...tap("Fällt"), ...expect("Zum Modul")),
  // Termine, Prüfungen, Anmeldungen
  screen("termine", "termine", "Termine: month and list", ...route("/termine")),
  screen("termine-tag", "termine", "Termine with a day picked in the month", ...route("/termine"), ...tap("Mi 18., 2"), ...expect("Abgabe Übungsblatt 4")),
  screen("termin", "termine", "An event's page", ...route("/termine"), "--tap-exact", "Abgabe Übungsblatt 4, Mi 18.11. · in 2 Tagen · 12:00 · S100", ...expect("Meine Notiz")),
  screen("termine-filter", "termine", "Termine's filter: topics and groups", ...route("/termine"), ...tap("Filter"), ...aria('heading "Themen und Gruppen"')),
  screen("termin-neu", "termine", "Neuer Termin", ...route("/termin-neu")),
  screen("pruefungen", "termine", "Prüfungen", ...route("/pruefungen")),
  screen("anmeldungen", "termine", "Anmeldungen", ...route("/anmeldungen")),
  // Unterlagen
  screen("unterlagen-neu", "unterlagen", "Neue Unterlagen", ...route("/unterlagen/neu")),
  screen("unterlagen-ordner", "unterlagen", "A folder of a course without a module", ...route("/studium"),
    "--tap-exact", "Studienfachberatung Wirtschaftswissenschaft 2 Unterlagen", ...aria('heading "Studienfachberatung Wirtschaftswissenschaft"')),
  screen("unterlagen-sitzungen", "unterlagen", "A module's sessions", ...route("/studium/S100"), ...tap("Alle 6 Sitzungen"), ...expect("S100 Mathe · 6 Sitzungen")),
  screen("unterlagen-weiteres", "unterlagen", "What a module's folder rarely needs", ...route("/unterlagen/weiteres?ordner=module:S100")),
  screen("unterlagen-eigene", "unterlagen", "A module's own files", ...route("/unterlagen/eigene/S100")),
  // Studium
  screen("studium", "studium", "Studium: modules, ECTS, grades", ...route("/studium")),
  screen("studium-suche", "studium", "Studium's search", ...route("/studium/suche"), "--type", "Makro", ...expect("E130")),
  screen("musterplan", "studium", "Musterstudienplan", ...route("/studium/musterplan")),
  screen("studium-variante", "studium", "Studium's path with a milestone's callout", ...route("/studium"), ...tap("Variante wählen"), ...expect("gewählt · laut Musterplan")),
  screen("modul", "studium", "A module's page (its documents)", ...route("/studium/S100")),
  // The iPad shows Überblick as a column next to the documents, without tabs.
  { ...screen("modul-ueberblick", "studium", "A module's page, Überblick (iPhone)", ...route("/studium/S100"), "--role", "tab", "--tap", "Überblick", ...aria('tab "Überblick" [selected]')), viewports: ["iphone"] },
  screen("modul-menue", "studium", "A module's ⋯ menu", ...route("/studium/S100"), "--tap-exact", "Mehr", ...expect("Status ändern")),
  screen("modulinfo", "studium", "A module's Modulinfo", ...route("/studium/info/S100")),
  screen("modul-bestanden", "studium", "A passed module's page", ...route("/studium/S110")),
  screen("modulstatus", "studium", "A module's status sheet", ...route("/modulstatus?code=S100")),
  screen("zielnote", "studium", "Zielnote", ...route("/zielnote")),
  // Lernplan, Karteikarten
  screen("lernplan", "lernplan", "Lernplan", ...route("/lernplan")),
  screen("lernplan-modul", "lernplan", "A module's Lernplan", ...route("/lernplan/B180")),
  screen("lernplan-leer", "lernplan", "A module's Lernplan without chapters", ...route("/lernplan/E210")),
  screen("lernplan-wochen", "lernplan", "Lernplan by week", ...route("/lernplan/wochen")),
  screen("kapitel", "lernplan", "Typing a module's chapters", ...route("/kapitel?code=E210")),
  screen("karteikarten", "lernplan", "Karteikarten", ...route("/karteikarten")),
  screen("stapel", "lernplan", "A deck", ...route("/karteikarten/demo-deck-b180")),
  screen("karte-neu", "lernplan", "A new card", ...route("/karte?deck=demo-deck-b180")),
  screen("lernsitzung", "lernplan", "A learning session", ...route("/lernsitzung?deck=demo-deck-b180")),
  screen("import", "lernplan", "Importing cards", ...route("/import?deck=demo-deck-b180")),
  // Postfach
  screen("postfach", "postfach", "Postfach", ...route("/postfach")),
  screen("mail", "postfach", "A mail", ...route("/postfach"), ...tap("Prüfungsamt"), ...expect("Antworten")),
  screen("mail-neu", "postfach", "Neue Mail", ...route("/mail-neu")),
  // Campus
  screen("mensa", "mensa", "Mensa at lunch", ...route("/mensa"), "--time", "12:00"),
  screen("kontakte", "kontakte", "Kontakte & Orte", ...route("/kontakte")),
];
