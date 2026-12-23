/** Journey definitions (onboardingToday) for scripts/journeys.mjs. */
import { aria, ecoba, expect, IPHONE, MENU, monday, next, tap } from "../journeys-args.mjs";

export const onboardingTodayJourneys = [
  // Termine, Prüfungen, Anmeldungen
  {
    id: "termine-day",
    area: "termine",
    covers: ["termine-month", "termine-day"],
    args: [
      ...monday("10:00"),
      ...IPHONE,
      "--route",
      "/termine",
      ...expect("November 2026", "HEUTE · MO 16.11."),
      ...tap("Mi 18., 2"),
      ...expect("MI 18.11.", "Abgabe Übungsblatt 4"),
    ],
  },
  {
    id: "termine-done",
    area: "termine",
    covers: ["termine-open", "detail-head", "detail-done"],
    args: [
      ...monday("10:00"),
      ...IPHONE,
      "--route",
      "/termine",
      ...expect("Abgabe Übungsblatt 4"),
      ...tap("Abgabe Übungsblatt 4, Mi"),
      ...expect("Frist · S100 Mathe"),
      ...tap("Erledigt"),
      ...expect("abgehakt, nicht mehr in Heute"),
    ],
  },
  {
    id: "pruefungen",
    area: "termine",
    covers: ["pruef-timeline", "pruef-period", "pruef-rows", "pruef-to-follow"],
    args: [
      ...monday("10:00"),
      ...IPHONE,
      "--route",
      "/pruefungen",
      ...expect("B290 Global Strategy", "TERMIN FOLGT", "29.01. – 13.02. · in 74 Tagen"),
    ],
  },
  {
    id: "anmeldungen",
    area: "termine",
    covers: ["anm-phases", "anm-when"],
    args: [
      ...monday("10:00"),
      ...IPHONE,
      "--route",
      "/anmeldungen",
      ...expect(
        "FÜR DEIN STUDIUM · OFFEN",
        "Tutorial on Global Strategy läuft seit Mo 02.11. · bis Fr 04.12., 12:00 · in 18 Tagen",
      ),
    ],
  },
  {
    // Without the Uni-Login: the first start skipped at its last step.
    id: "termine-lock",
    area: "termine",
    covers: ["termine-lock"],
    args: [
      ...monday("14:00"),
      ...IPHONE,
      "--no-demo",
      ...tap("Los geht"),
      ...ecoba,
      ...next(5),
      ...tap("Später"),
      ...expect("1. FS · WS 2026/27"),
      ...MENU,
      "--tap-exact",
      "Termine",
      ...expect("Abgaben aus ILIAS", "Mit deinem Uni-Login kommen die Abgabetermine deiner Kurse dazu."),
      ...aria('button "Uni-Login eintragen"'),
    ],
  },
];
