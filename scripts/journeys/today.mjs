/** Heute's journeys for scripts/journeys.mjs; those about missing or old data are in todayData.mjs. */
import { aria, expect, IPHONE, monday, tap } from "../journeys-args.mjs";

/** Global Strategy's groups: ILIAS names the student's, "Tutorial 3: Thursday 4 pm - 6 pm". */
const STRATEGY_GROUPS = "/gruppe?kurs=WS%202026%2F27%7CB290%7Cexercise";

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
        "Montag, 16. November",
        "3. FS · WS 2026/27",
        "Abgabe Übungsblatt 4",
        "Mi 18.11. · in 2 Tagen · 12:00",
        "Woche 6 / 16 · noch 82 Tage",
      ),
      ...aria('button "ECTS 51 / 180 OP bestanden" - button "Gesamtnote 2,16 Zielnote 2,0"', 'tab "Fristen'),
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
      ...expect("Guten Tag", "4 Änderungen", "7 neue Unterlagen", "Gruppe wählen (2)"),
    ],
  },
  {
    // The dashboard's order: the deadline, exam and Lernen, ECTS and grade, the semester, the week, the lists, then the notices.
    id: "heute-order",
    area: "heute",
    covers: ["heute-glance", "heute-strip", "heute-week", "heute-changes"],
    args: [
      ...monday("14:00"),
      ...IPHONE,
      ...aria(
        'button "Nächste Frist Abgabe Übungsblatt 4 Mi 18.11. · in 2 Tagen · 12:00" - button "Nächste Prüfung Klausur Global Strategy Mo 07.12. · in 21 Tagen" - button "Lernen 2 Std. 35 Min. noch nichts abgehakt · 13 Karten" - button "ECTS 51 / 180 OP bestanden" - button "Gesamtnote 2,16 Zielnote 2,0" - text: Semesterverlauf',
        'beginnt später - button "Gruppe wählen (2)"',
        'button "6 weitere Fristen" - button "4 Änderungen 2 im Stundenplan · 2 in ILIAS" - button "7 neue Unterlagen" - button "Seiten und Einstellungen"',
      ),
      "--expect-not",
      "Als Nächstes",
    ],
  },
  {
    // Exams not registered stand where notices do, above the tiles.
    id: "heute-registration",
    area: "heute",
    covers: ["heute-registration"],
    args: [
      "--date",
      "2027-01-14",
      "--time",
      "10:00",
      ...IPHONE,
      ...aria('button "4 Prüfungen nicht angemeldet noch 4 Tage" - button "Nächste Frist'),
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
      // Global Strategy isn't asked for: its tutorial's English title in ILIAS names the slot.
      ...tap("Gruppe wählen (2)"),
      ...expect("Jahresabschluss Tutorium", "Quant. Methoden Übung"),
      "--expect-not",
      "Global Strategy Übung",
      ...tap("Jahresabschluss Tutorium"),
      ...expect("Wähle deine Gruppe, dann zeigt deine Woche nur sie."),
    ],
  },
  {
    // The last course without a group is the button's own: the opened list, which would say it again, is gone.
    id: "heute-group-chosen",
    area: "heute",
    covers: ["heute-groups"],
    args: [
      ...monday("14:00"),
      ...IPHONE,
      ...tap("Gruppe wählen (2)", "Jahresabschluss Tutorium", "Gruppe 1"),
      ...aria('button "Gruppe wählen: Quant. Methoden Übung"'),
      "--expect-aria-not",
      'button "Quant. Methoden Übung"',
    ],
  },
  {
    // What ILIAS says can be read wrongly: the student picks another group, and takes that back.
    id: "heute-group-corrected",
    area: "heute",
    covers: ["heute-groups"],
    args: [
      ...monday("14:00"),
      ...IPHONE,
      "--route",
      STRATEGY_GROUPS,
      ...expect("Laut ILIAS bist du in Tutorial 3. Stimmt das nicht, wähle deine Gruppe.", "laut ILIAS"),
      ...tap("Gruppe 1"),
      "--link",
      STRATEGY_GROUPS,
      ...expect("Du hast diese Gruppe statt der aus ILIAS gewählt.", "laut ILIAS"),
      ...tap("Wahl zurücknehmen"),
      "--link",
      STRATEGY_GROUPS,
      ...expect("Laut ILIAS bist du in Tutorial 3."),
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
