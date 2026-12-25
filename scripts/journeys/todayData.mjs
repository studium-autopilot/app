/** Heute without a login, without data or with old data, for scripts/journeys.mjs. */
import { aria, ecoba, expect, IPHONE, monday, next, tap } from "../journeys-args.mjs";

export const todayDataJourneys = [
  {
    id: "heute-no-login-ipad",
    area: "heute",
    covers: ["heute-missing-data"],
    args: [
      ...monday("14:00"),
      "--viewport",
      "ipad",
      "--no-demo",
      ...tap("Los geht"),
      ...ecoba,
      ...next(4),
      ...tap("Später"),
      ...expect(
        "Änderungen noch nicht geladen",
        "Neue Unterlagen nur mit Uni-Login",
        "Der Lernplan ist noch nicht geladen.",
      ),
      "--expect-not",
      "Keine",
      "--expect-not",
      "steht im Lernplan nichts an",
    ],
  },
  {
    id: "heute-fresh",
    area: "heute",
    covers: ["heute-data-age", "heute-login"],
    args: [
      ...monday("14:00"),
      "--viewport",
      "ipad",
      ...expect("Abgabe Übungsblatt 4"),
      "--expect-not",
      "Stand ",
      "--expect-not",
      "Mit der Uni verbinden",
    ],
  },
  {
    id: "heute-vpn",
    area: "heute",
    covers: ["heute-vpn"],
    args: [
      ...monday("14:00"),
      ...IPHONE,
      "--network",
      "outside",
      ...expect("nur mit eduVPN erreichbar", "Abgabe Übungsblatt 4"),
      ...aria('button "Aktualisieren"'),
    ],
  },
];
