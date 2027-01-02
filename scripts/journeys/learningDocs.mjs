/** Journey definitions (learningDocs) for scripts/journeys.mjs. */
import { aria, expect, IPHONE, monday, tap } from "../journeys-args.mjs";

export const learningDocsJourneys = [
  {
    // The week's chapters by date, each saying it, one of them due in December; the number is what is still to do.
    id: "lernplan-week",
    area: "lernplan",
    covers: ["lp-week"],
    args: [
      ...monday("14:00"),
      ...IPHONE,
      "--route",
      "/lernplan",
      ...tap("Diese Woche eingeplant"),
      ...expect("Diese Woche eingeplant noch 2 Kapitel · 2 Std."),
      ...aria(
        'bis So 22.11. · 2 Std. 30 Min. - checkbox "Kapitel abhaken" [checked] - button "S100 3 Optimierung',
        `bis So 29.11. · 1 Std. 15 Min. - checkbox "Kapitel abhaken" - 'button "B180 IV Bilanz: Darstellung der Vermögenslage bis So 06.12.`,
      ),
    ],
  },
  {
    // Planned before the lecture, S100's later chapters hang on lecture dates that are only estimated.
    id: "lernplan-estimated",
    area: "lernplan",
    covers: ["modul-flags"],
    args: [
      ...monday("14:00"),
      ...IPHONE,
      "--route",
      "/lernplan",
      ...tap("Einstellungen des Lernplans"),
      "--role",
      "switch",
      ...tap("Vor der Vorlesung", "Fertig"),
      ...expect("13 Karten für heute"),
      ...tap("S100 Mathe"),
      ...expect(
        "3 Optimierung von univariaten Funktionen 1 Std. 15 Min. · geschätzt",
        "4 Multivariate Funktionen 1 Std. · geschätzt",
      ),
    ],
  },
  // Einstellungen
  {
    id: "einstellungen",
    area: "einstellungen",
    covers: ["einst-list"],
    args: [
      ...monday("14:00"),
      ...IPHONE,
      "--route",
      "/einstellungen",
      ...aria('button "Uni-Login Verbunden"', 'button "KI-Assistenten Aus"'),
    ],
  },
  {
    id: "einstellungen-privacy",
    area: "einstellungen",
    covers: ["einst-about", "einst-privacy"],
    args: [
      ...monday("14:00"),
      ...IPHONE,
      "--route",
      "/einstellungen/ueber",
      ...tap("Datenschutz"),
      ...expect("# opened: https://studium-autopilot.github.io/datenschutz/"),
    ],
  },
];
