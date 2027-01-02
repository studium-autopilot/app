/** Journey definitions (the first start from its first words to Heute) for scripts/journeys.mjs. */
import { aria, byHand, ecoba, expect, IPHONE, monday, tap, toList } from "../journeys-args.mjs";

/** The sign-in on the campus; "demo" is the only name anything here signs in with. */
const demoLogin = [
  ...tap("Mit der Uni verbinden"),
  "--field",
  "Benutzername",
  "--type",
  "demo",
  "--field",
  "Passwort",
  "--type",
  "x",
  "--tap-exact",
  "Verbinden",
];

const START = ["Vorlesungen, Übungen, Abgaben und Prüfungen aus ILIAS und Alma."];

const OLD_LINK =
  "/einrichtung?von=obsidian&v=1&studiengang=ecoba-po2023&beginn=WS%202025%2F26&vorname=Kim&zielnote=1%2C7";

export const firstStartJourneys = [
  {
    // The student signs in, Alma names programme and semester, they confirm, and Heute has their dates.
    id: "einrichtung",
    area: "einrichtung",
    covers: ["einr-start", "einr-login", "einr-confirm", "einr-finish"],
    args: [
      ...monday("14:00"),
      ...IPHONE,
      "--no-demo",
      "--network",
      "open",
      ...expect(...START),
      ...aria('heading "Dein Semester liegt vor dir."'),
      // The pages after this one are made already; nobody may come upon their buttons here.
      "--expect-aria-not",
      ", ändern",
      ...tap("Mit der Uni verbinden"),
      ...expect("Dein Passwort wird verschlüsselt auf diesem Gerät gespeichert und nur an die Uni Tübingen gesendet."),
      ...tap("Zurück"),
      ...demoLogin,
      ...expect("Economics and Business Administration", "Seit WS 2025/26, Prüfungsordnung 2023"),
      "--tap-exact",
      "Stimmt",
      ...expect("Guten Tag", "Abgabe Übungsblatt 4"),
    ],
  },
  {
    // The same way in the Windows app, over the road as a worker draws it: to the list on the ground and back, and down on Heute.
    id: "einrichtung-moving",
    area: "einrichtung",
    covers: ["einr-start", "einr-login", "einr-confirm", "einr-finish"],
    args: [
      ...monday("14:00"),
      "--viewport",
      "ipad-11",
      "--desktop",
      "--moving-ground",
      "--no-demo",
      "--network",
      "open",
      // Without a graphics chip, beside other journeys, the road alone needs up to the 10 s a check waits.
      "--wait",
      "8000",
      ...aria('"Dein Semester als Weg: Montag, 16. November"'),
      ...demoLogin,
      ...expect("Economics and Business Administration", "Seit WS 2025/26, Prüfungsordnung 2023"),
      "--tap-exact",
      "Stimmt",
      ...expect("Guten Tag", "Abgabe Übungsblatt 4"),
    ],
  },
  {
    // By hand: nothing is chosen beforehand, and Heute says what comes with the Uni-Login.
    id: "einrichtung-by-hand",
    area: "einrichtung",
    covers: ["einr-programme", "einr-semester", "einr-finish"],
    args: [
      ...monday("14:00"),
      ...IPHONE,
      "--no-demo",
      ...toList,
      ...expect("Was studierst du?"),
      ...ecoba,
      ...expect("In welchem Semester bist du?"),
      ...aria('button "Weiter" [disabled]'),
      ...tap("1. Semester"),
      "--tap-exact",
      "Weiter",
      ...expect("Woche 6 von 16", "Stundenplan noch nicht geladen"),
    ],
  },
  {
    // The Variante is asked where the semester hangs on it, and only there; on an iPad.
    id: "einrichtung-ipad",
    area: "einrichtung",
    covers: ["einr-semester", "einr-variante"],
    args: [
      ...monday("14:00"),
      "--viewport",
      "ipad",
      "--no-demo",
      "--central",
      "bundled",
      ...toList,
      ...ecoba,
      ...tap("1. Semester"),
      "--expect-not",
      "Welche Variante?",
      ...tap("3. Semester"),
      ...expect("Welche Variante?", "Seit WS 2025/26"),
      ...aria('button "Weiter" [disabled]'),
      "--tap-exact",
      "Economics",
      "--tap-exact",
      "Weiter",
      ...expect("Woche 6 von 16"),
    ],
  },
  {
    // What the university says can be changed, and every page leads back to the one before it.
    id: "einrichtung-way-back",
    area: "einrichtung",
    covers: ["einr-way-back"],
    args: [
      ...monday("14:00"),
      ...IPHONE,
      "--no-demo",
      ...toList,
      ...ecoba,
      ...expect("In welchem Semester bist du?"),
      ...tap("Zurück"),
      ...expect("Was studierst du?"),
      ...tap("Zurück"),
      ...aria('button "Studiengang selbst wählen"'),
      ...tap("Zurück"),
      ...expect(...START),
    ],
  },
  {
    // Off the campus the page says so before anybody types; who wants to sign in all the same can.
    id: "einrichtung-outside",
    area: "einrichtung",
    covers: ["einr-outside"],
    args: [
      ...monday("14:00"),
      ...IPHONE,
      "--no-demo",
      "--network",
      "outside",
      ...tap("Mit der Uni verbinden"),
      ...aria('button "Nochmal prüfen"', 'button "Studiengang selbst wählen"'),
      ...tap("Trotzdem anmelden"),
      ...aria('textbox "Benutzername"', 'button "Verbinden" [disabled]'),
    ],
  },
  {
    // The Obsidian plugin's old link opens the first start as it is, and none of its answers is taken.
    id: "einrichtung-old-link",
    area: "einrichtung",
    covers: ["einr-start"],
    args: [
      ...monday("14:00"),
      ...IPHONE,
      "--no-demo",
      "--route",
      OLD_LINK,
      ...expect(...START),
      ...toList,
      ...expect("Was studierst du?"),
      ...byHand().slice(toList.length),
      "--expect-not",
      "Kim",
    ],
  },
  {
    // The same link with a student who is set up: Heute, unchanged.
    id: "einrichtung-old-link-set-up",
    area: "einrichtung",
    covers: ["einr-start"],
    args: [
      ...monday("14:00"),
      ...IPHONE,
      "--route",
      "/mensa",
      "--link",
      OLD_LINK,
      ...aria('heading "Guten Tag"'),
      "--expect-not",
      "Kim",
    ],
  },
];
