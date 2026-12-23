/**
 * The journey suite's journeys of the finished student (`--demo done`): what a student who has
 * passed everything sees and the normal demo never does, one journey per page. The rules of `journeys.mjs` hold; each check here
 * fails without `--demo done` (the map's lines say how).
 */
import { aria, expect, IPHONE, monday, tap } from "./journeys-args.mjs";

const DONE = ["--demo", "done"];

export const DONE_JOURNEYS = [
  {
    // Every ECTS in and the regular study time over; the Zielnote reached, then a better one that wasn't.
    id: "done-studium",
    area: "studium",
    covers: ["studium-head", "studium-zielnote"],
    args: [
      ...DONE,
      ...monday("14:00"),
      ...IPHONE,
      "--route",
      "/studium",
      ...expect("Regelstudienzeit vorbei", "180 / 180"),
      ...aria('button "Zielnote 2,0 Erreicht"'),
      ...tap("Zielnote 2,0 Erreicht"),
      "--type",
      "1,7",
      ...tap("Sichern"),
      ...aria('button "Zielnote 1,7 Nicht erreicht"'),
    ],
  },
  {
    // No module left this semester: no plan and no "Ohne Lernplan", and the way to the modules.
    id: "done-lernplan",
    area: "lernplan",
    covers: ["lp-empty"],
    args: [
      ...DONE,
      ...monday("15:00"),
      ...IPHONE,
      "--route",
      "/lernplan",
      ...expect("In diesem Semester steht für kein Modul eine Prüfung an."),
      "--expect-not",
      "Ohne Lernplan",
      ...tap("Module ansehen"),
      ...expect("Regelstudienzeit vorbei"),
    ],
  },
  {
    // Every window hidden and no course booked in Alma: an old link to Anmeldungen opens Termine without "Läuft".
    id: "done-anmeldungen",
    area: "termine",
    covers: ["termine-registrations"],
    args: [
      ...DONE,
      ...monday("14:00"),
      ...IPHONE,
      "--route",
      "/anmeldungen",
      ...aria('heading "Termine"'),
      "--expect-not",
      "LÄUFT",
    ],
  },
];
