/** Heute without a login, without data or with old data, for scripts/journeys.mjs. */
import { aria, byHand, expect, IPHONE, monday } from "../journeys-args.mjs";

export const todayDataJourneys = [
  {
    // Also above the line that says how old the data is.
    id: "heute-registration-offline",
    area: "heute",
    covers: ["heute-registration", "heute-data-age"],
    args: [
      "--date",
      "2027-01-14",
      "--time",
      "10:00",
      ...IPHONE,
      "--network",
      "offline",
      ...aria('button "4 Prüfungen nicht angemeldet noch 4 Tage" - text: Keine Verbindung · Stand 10:00'),
    ],
  },
  {
    // Without the login and before any data: the way to the login, no "keine", no card about documents that aren't there.
    id: "heute-no-login",
    area: "heute",
    covers: ["heute-login", "heute-missing-data"],
    args: [
      ...monday("14:00"),
      ...IPHONE,
      "--no-demo",
      ...byHand(),
      ...expect(
        "Mit der Uni verbinden",
        "Noch nicht geladen Nächste Frist Noch nicht geladen Nächste Prüfung",
        "Stundenplan noch nicht geladen",
        "Fristen sind noch nicht geladen.",
      ),
      "--expect-not",
      "Frag Claude oder ChatGPT",
      "--expect-not",
      "Keine",
      ...aria('button "Uni-Login eintragen"'),
      "--tap-exact",
      "Später",
      "--expect-not",
      "Mit der Uni verbinden",
    ],
  },
  {
    id: "heute-no-login-ipad",
    area: "heute",
    covers: ["heute-missing-data"],
    args: [
      ...monday("14:00"),
      "--viewport",
      "ipad",
      "--no-demo",
      ...byHand(),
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
    // Offline since yesterday: the page says from when it is.
    id: "heute-offline-old",
    area: "heute",
    covers: ["heute-data-age"],
    args: [
      ...monday("18:00"),
      ...IPHONE,
      "--network",
      "offline",
      ...expect("Keine Verbindung · Stand 18:00"),
      "--clock",
      "50400000",
      ...expect("Dienstag, 17. November", "Keine Verbindung · Stand gestern, 18:00"),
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
