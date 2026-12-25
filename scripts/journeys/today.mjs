/** Heute's journeys for scripts/journeys.mjs; those about missing or old data are in todayData.mjs. */
import { aria, expect, IPHONE, monday, tap } from "../journeys-args.mjs";

export const todayJourneys = [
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
    id: "heute-search",
    area: "heute",
    covers: ["heute-search"],
    args: [
      ...monday("14:00"),
      ...IPHONE,
      ...aria('button "Suchen"'),
      "--tap-exact",
      "Suchen",
      ...aria('heading "Suche"'),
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
