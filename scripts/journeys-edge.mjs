/**
 * The journey suite's journeys of the edge case (`--demo edge`): the rarer states the normal demo
 * never shows, one journey per page they are on. The rules of `journeys.mjs` hold; each check here fails without `--demo edge`
 * (the map's lines say how).
 */
import { aria, expect, IPHONE, MENU, monday, showAll, tap } from "./journeys-args.mjs";

const EDGE = ["--demo", "edge"];

export const EDGE_JOURNEYS = [
  {
    // The central data's notice, five timetable changes and the kinds only Alma's revisions bring; S100's sheet 4 as a central
    // deadline beside ILIAS's.
    id: "edge-heute",
    area: "heute",
    covers: ["heute-notice", "heute-changes", "heute-changes-page"],
    args: [
      ...EDGE,
      ...monday("14:00"),
      ...IPHONE,
      ...expect(
        "ILIAS zeigt Kurstermine seit dem Update anders an: Einzelne Termine können fehlen, ein Fix kommt.",
        "7 Änderungen",
        "5 im Stundenplan · 2 in ILIAS",
        "S100 Mathe: Abgabe Übungsblatt 4",
      ),
      ...aria('button "Mi 18.11. Abgabe Übungsblatt 4 in 2 Tagen · 12:00 · Mathe"'),
      ...tap("7 Änderungen"),
      ...expect(
        "STUNDENPLAN",
        "findet statt · Vorlesung · 08:00–10:00 · Kupferbau, Hörsaal 21",
        "neuer Termin · Übung · 14:00–16:00 · Neue Aula, Hörsaal 10",
        "Raum und Zeit geändert · Vorlesung · 16:00–18:00 statt 14:00–16:00 · Brechtbau, Raum 037 statt Kupferbau, Hörsaal 23",
      ),
    ],
  },
  {
    // A source line "geprüft …", then the central half of S100's sheet 4 showing the tick set on the ILIAS half.
    id: "edge-termine",
    area: "termine",
    covers: ["detail-source", "detail-done"],
    args: [
      ...EDGE,
      ...monday("14:00"),
      ...IPHONE,
      "--route",
      "/termine",
      ...expect("Montag, 16. November"),
      ...showAll,
      ...tap("Abende mit Literatur und Musik, läuft"),
      ...expect("geprüft 12.11.2026"),
      "--back",
      ...expect("Montag, 16. November"),
      "--tap-exact",
      "Abgabe Übungsblatt 4, Mi 18.11. · in 2 Tagen · 12:00 · S100 Mathe",
      ...tap("Erledigt", "Zurück"),
      ...expect("Montag, 16. November"),
      ...tap("S100 Mathe: Abgabe Übungsblatt 4"),
      ...expect("mit der ILIAS-Abgabe abgehakt, nicht mehr in Heute, Erinnerungen und Widgets"),
    ],
  },
  {
    // One sheet per tutorial weekday, "je nach Gruppe" until a group is picked.
    id: "edge-groups",
    area: "termine",
    covers: ["detail-group-dates"],
    args: [
      ...EDGE,
      "--date",
      "2026-11-27",
      "--time",
      "10:00",
      ...IPHONE,
      "--route",
      "/termine",
      ...aria(
        'button "B180 Jahresabschluss: Abgabe Übungsblatt 5 (Tutorium Di), geschätzt, je nach Gruppe, So 29.11. · in 2 Tagen · 12:00"',
      ),
      ...tap("Übungsblatt 5 (Tutorium Di)"),
      ...expect("in 2 Tagen · geschätzt · je nach Gruppe"),
      ...tap("Gruppe wählen"),
      ...expect("Jahresabschluss Tutorium"),
      "--tap-exact",
      "Gruppe 3",
      ...expect("B180 Jahresabschluss: Abgabe Übungsblatt 5 (Tutorium Mi)"),
      "--expect-not",
      "(Tutorium Di)",
    ],
  },
  {
    // The resit's exam as the other sitting on Prüfungen; a talk whose window names only its opening on Termine.
    id: "edge-pruefungen",
    area: "termine",
    covers: ["pruef-other-sitting", "termine-talk-closes"],
    args: [
      ...EDGE,
      ...monday("14:00"),
      ...IPHONE,
      "--route",
      "/pruefungen",
      ...aria('button "S100 Mathe, Nachholtermin Mi 31.03."'),
      ...MENU,
      "--tap-exact",
      "Termine",
      ...showAll,
      ...aria(
        'button "Anmeldung: Wie Märkte Vertrauen schaffen: Ökonomie der Reputation, freiwillig, läuft seit Fr 13.11. · bis Fr 20.11. · in 4 Tagen"',
      ),
    ],
  },
  {
    // A central chapter list arriving after the student's own, then its chapters' flags.
    id: "edge-lernplan",
    area: "lernplan",
    covers: ["modul-switch", "modul-flags"],
    args: [
      ...EDGE,
      ...monday("14:00"),
      ...IPHONE,
      "--route",
      "/lernplan/E210",
      ...expect("Für E210 gibt es jetzt eine zentrale Kapitelliste.", "Eigene Kapitelliste"),
      ...tap("Wechseln"),
      ...expect(
        "0 von 4 Kapiteln verstanden",
        "1 Std. 10 Min. · Zwischentest Do 26.11.",
        "55 Min. · Folien fehlen noch",
      ),
    ],
  },
  {
    // B180's leech, forgotten eight times, and taking its mark off.
    id: "edge-karten",
    area: "lernplan",
    covers: ["karte-edit"],
    args: [
      ...EDGE,
      ...monday("14:00"),
      ...IPHONE,
      "--route",
      "/karteikarten/demo-deck-b180",
      ...expect("12 Karten · 1 schwierig"),
      ...tap("Imparitätsprinzip"),
      ...expect("8× vergessen · schwierig"),
      ...aria('button "Markierung entfernen"'),
      ...tap("Markierung entfernen"),
      "--expect-not",
      "8× vergessen · schwierig",
      ...aria('button "Aussetzen"'),
    ],
  },
  {
    // A resit date: the module's headline after moving S100 to the Nachholtermin (the status sheet through the page's ⋯; the
    // exam's form is Modulinfo's, not the headline's).
    id: "edge-studium",
    area: "studium",
    covers: ["studium-module-head"],
    args: [
      ...EDGE,
      ...monday("14:00"),
      ...IPHONE,
      "--route",
      "/studium/S100",
      "--tap-exact",
      "Mehr",
      ...aria('button "Status ändern"'),
      ...tap("Status ändern", "Prüfung Haupttermin", "Nachholtermin", "Fertig"),
      ...expect("Nachholprüfung in 135 Tagen", "Mi 31.03., 12:00–13:30 · 2. Versuch"),
    ],
  },
];
