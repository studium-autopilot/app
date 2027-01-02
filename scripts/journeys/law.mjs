/** Journey definitions (law: the Schwerpunktbereich and the Freiversuch) for scripts/journeys.mjs. */
import { aria, expect, IPHONE, monday, next, tap } from "../journeys-args.mjs";

const LAW = "Staatsexamen Rechtswissenschaft / Jura";

/** The first start as a law student who began in this semester. */
const began = (semester) => [
  ...monday("10:00"),
  ...IPHONE,
  "--no-demo",
  ...tap("Los geht"),
  "--field",
  "Studiengang suchen",
  "--type",
  LAW,
  "--tap-exact",
  LAW,
  ...next(),
  ...tap(semester),
  ...next(),
  ...next(),
  ...tap("Später"),
];

export const lawJourneys = [
  {
    // Chosen on its page, switched, and left open again; Studium's row says which it is each time.
    id: "jura-schwerpunkt",
    area: "studium",
    covers: ["studium-law-focus"],
    args: [
      ...began("WS 2024/25"),
      "--link",
      "/studium",
      ...expect("noch offen, 13 Bereiche zur Wahl"),
      "--tap",
      "Schwerpunktbereich",
      ...tap("7a Kriminalwissenschaften"),
      ...expect("PFLICHTFÄCHER IM WINTERSEMESTER", "Jugendstrafrecht"),
      ...tap("7a wählen"),
      ...expect("Dein Schwerpunktbereich"),
      ...tap("Anderen ansehen", "2 Zivilverfahrens", "Zu 2 wechseln"),
      "--link",
      "/studium",
      ...aria('button "2 Zivilverfahrens- und Insolvenzrecht'),
      "--link",
      "/studium/schwerpunkt",
      ...tap("Wahl wieder offen lassen"),
      "--link",
      "/studium",
      ...expect("noch offen, 13 Bereiche zur Wahl"),
    ],
  },
  {
    // The first semester asks nothing; the Freiversuch is found on the Staatsprüfung's own page.
    id: "jura-freiversuch",
    area: "studium",
    covers: ["studium-law-free-attempt"],
    args: [
      ...began("WS 2026/27"),
      "--link",
      "/studium",
      "--expect-not",
      "13 Bereiche zur Wahl",
      "--link",
      "/studium/StP",
      ...tap("Freiversuch"),
      ...expect("Herbst 2030", "Diese Semester zählen nicht mit"),
    ],
  },
];
