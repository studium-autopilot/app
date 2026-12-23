/** Heute's journeys for scripts/journeys.mjs; those about missing or old data are in todayData.mjs. */
import { aria, expect, IPHONE, monday, tap } from "../journeys-args.mjs";

export const todayJourneys = [
  {
    id: "heute-core",
    area: "heute",
    covers: ["heute-head", "heute-glance", "heute-tiles", "heute-strip", "heute-lists"],
    args: [
      ...monday("14:00"),
      ...IPHONE,
      ...expect(
        "Guten Tag",
        "Montag, 16. November 2026",
        "3. FS · WS 2026/27",
        "Abgabe Übungsblatt 4",
        "Mi 18.11. · in 2 Tagen · 12:00",
        "Woche 6 / 16 · noch 82 Tage",
      ),
      // ECTS, grade and strip close the page since the next class leads it.
      ...aria(
        'tab "Fristen',
        'weitere Fristen" - button "ECTS 51 / 180 OP bestanden" - button "Gesamtnote 2,16 Zielnote 2,0"',
      ),
    ],
  },
  {
    id: "heute-ipad",
    area: "heute",
    covers: ["heute-changes", "heute-new-docs", "heute-groups"],
    args: [
      ...monday("14:00"),
      "--viewport",
      "ipad",
      ...expect("Guten Tag", "4 Änderungen", "7 neue Unterlagen", "Übungsgruppe fehlt"),
    ],
  },
  {
    // The class that runs, a second one beside it, then the rest of the day, then the changes: the order is the point.
    id: "heute-next",
    area: "heute",
    covers: ["heute-next", "heute-day", "heute-changes"],
    args: [
      ...monday("10:30"),
      ...IPHONE,
      ...aria(
        'heading "Als Nächstes" [level=1] - button "Mo 16.11. Mathe · Vorlesung läuft bis 12:00 · Kupferbau, Hörsaal 21" - button "Mo 16.11. Mikro II · Vorlesung läuft bis 12:45 · Kupferbau, Hörsaal 24" - button "14:00 Global Strategy · Seminar bis 16:00 · Brechtbau, Raum 037"',
        'button "4 Änderungen 2 im Stundenplan · 2 in ILIAS" - button "7 neue Unterlagen" - button "Nächste Frist',
      ),
      ...tap("Mathe · Vorlesung"),
      ...expect("Montag, 16. November · heute", "Zum Modul"),
    ],
  },
  {
    id: "heute-next-cancelled",
    area: "heute",
    covers: ["heute-next"],
    args: [
      "--date",
      "2026-11-17",
      "--time",
      "07:30",
      ...IPHONE,
      ...aria(
        'heading "Als Nächstes" [level=1] - button "08:00 Jahresabschluss · Vorlesung fällt aus · heute · bis 10:00" - button "Di 17.11. Makro II · Vorlesung heute · 12:15–13:45 · Kupferbau, Hörsaal 24"',
      ),
    ],
  },
  {
    id: "heute-next-moved",
    area: "heute",
    covers: ["heute-next"],
    args: [
      "--date",
      "2026-11-18",
      "--time",
      "09:00",
      ...IPHONE,
      ...expect(
        "Makro II · Vorlesung Raum geändert · heute · 10:00–12:00 · Kupferbau, Hörsaal 25 statt Neue Aula, Hörsaal 10",
        "12:15 Makro II · Vorlesung fällt aus · bis 13:45",
      ),
    ],
  },
  {
    // Friday evening: the next class is Monday's, and says so.
    id: "heute-next-weekend",
    area: "heute",
    covers: ["heute-next"],
    args: [
      "--date",
      "2026-11-20",
      "--time",
      "20:00",
      ...IPHONE,
      ...expect("Als Nächstes Mo 23.11. Mathe · Vorlesung in 3 Tagen · 10:00–12:00"),
    ],
  },
  {
    id: "heute-next-exam",
    area: "heute",
    covers: ["heute-next"],
    args: [
      "--date",
      "2027-02-08",
      "--time",
      "08:30",
      ...IPHONE,
      ...expect("Als Nächstes Mo 08.02. Klausur S100 Mathe heute · 12:00–13:30"),
    ],
  },
  {
    // Exams not registered stay above what comes next.
    id: "heute-next-registration",
    area: "heute",
    covers: ["heute-registration", "heute-next"],
    args: [
      "--date",
      "2027-01-14",
      "--time",
      "10:00",
      ...IPHONE,
      ...aria(
        'button "4 Prüfungen nicht angemeldet noch 4 Tage" - heading "Als Nächstes" [level=1] - button "Do 14.01. Jahresabschluss · Übung läuft bis 12:00',
      ),
    ],
  },
  {
    id: "heute-search",
    area: "heute",
    covers: ["heute-search"],
    args: [
      ...monday("14:00"),
      "--viewport",
      "iphone,ipad",
      ...aria('button "Suchen"'),
      "--tap-exact",
      "Suchen",
      ...aria('heading "Suche"'),
    ],
  },
  {
    id: "heute-groups",
    area: "heute",
    covers: ["heute-groups"],
    args: [
      ...monday("14:00"),
      ...IPHONE,
      ...tap("Übungsgruppe wählen (3)"),
      ...expect("Jahresabschluss Tutorium", "Global Strategy Übung", "Quant. Methoden Übung"),
      ...tap("Global Strategy Übung"),
      ...expect("Wähle deine Gruppe, dann zeigt deine Woche nur sie."),
    ],
  },
  {
    id: "heute-session",
    area: "heute",
    covers: ["heute-week", "heute-session", "heute-session-actions"],
    args: [
      ...monday("14:00"),
      ...IPHONE,
      ...expect("Fällt"),
      ...tap("Fällt"),
      ...expect("Dienstag, 17. November · morgen", "Zum Modul"),
    ],
  },
  {
    id: "heute-todo",
    area: "heute",
    covers: ["heute-todo"],
    args: [
      ...monday("14:00"),
      ...IPHONE,
      ...tap("To-dos"),
      "--type",
      "Testaufgabe",
      ...tap("Hinzufügen"),
      ...aria('tab "To-dos 5"', 'checkbox "Testaufgabe erledigt"'),
    ],
  },
  {
    id: "heute-changes-page",
    area: "heute",
    covers: ["heute-changes-page"],
    args: [
      ...monday("10:00"),
      ...IPHONE,
      "--route",
      "/aenderungen",
      ...expect("STUNDENPLAN", "Raum geändert"),
      "--expect-not",
      "Keine Änderungen.",
    ],
  },
  {
    id: "heute-exam-season",
    area: "heute",
    covers: ["heute-exam-season"],
    args: [
      "--date",
      "2027-02-08",
      "--time",
      "14:00",
      ...IPHONE,
      ...expect("PRÜFUNGSZEIT", "B290 Global Strategy", "HEUTE LERNEN"),
    ],
  },
];
