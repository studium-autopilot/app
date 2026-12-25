/**
 * Heute's journeys on an iPhone, each with all three designs of the switch "Heute (Test)": the facts are the same, so the checks
 * are the names VoiceOver reads, and what is under the designs. A journey without a suffix is Plakat, the start value.
 */
import { aria, ecoba, expect, IPHONE, monday, nav, next, tap } from "../journeys-args.mjs";

const LOOKS = { Plakat: "", Zifferblatt: "-zifferblatt", Wandtafel: "-wandtafel" };
const day = (date, time) => ["--date", date, "--time", time];
const gone = (...texts) => texts.flatMap((text) => ["--expect-not", text]);
/** Chosen as a student does, on top of Mehr. */
const choose = (look) =>
  look === "Plakat" ? [] : [...nav("Mehr"), "--role", "tab", "--tap-exact", look, ...nav("Heute")];

/** `before`: steps that lead to Heute; `steps` may ask which design it is, where the ways differ. */
const everyLook = ({ id, covers, page, before = [], steps }) =>
  Object.entries(LOOKS).map(([look, suffix]) => ({
    id: `${id}${suffix}`,
    area: "heute",
    covers,
    args: [...page, ...IPHONE, ...before, ...choose(look), ...steps(look)],
  }));

/** The week's card; on the board it opens in its place. */
const week = (look, label = "Ganzer Stundenplan") => (look === "Wandtafel" ? tap(label) : []);

const PHONE = [
  {
    id: "heute-core",
    covers: ["heute-head", "heute-glance", "heute-tiles", "heute-strip", "heute-lists"],
    page: monday("14:00"),
    steps: () => [
      ...expect(
        "Guten Tag",
        "Montag, 16. November",
        "3. FS · WS 2026/27",
        "Global Strategy · Seminar · läuft bis 16:00 · Brechtbau, Raum 037",
        "Abgabe Übungsblatt 4",
        "Klausur Global Strategy",
        "neu in ILIAS",
        "Karten fällig",
        "Woche 6 / 16 · noch 82 Tage",
      ),
      ...aria(
        'tab "Fristen',
        'weitere Fristen" - button "ECTS 51 / 180 OP bestanden" - button "Gesamtnote 2,16 Zielnote 2,0"',
      ),
    ],
  },
  {
    // The class that runs, a second one beside it, the rest of the day with its rooms, and what changed.
    id: "heute-next",
    covers: ["heute-next", "heute-day", "heute-changes"],
    page: monday("10:30"),
    steps: () => [
      ...expect(
        "noch 90 Min.",
        "Mathe · Vorlesung · läuft bis 12:00 · Kupferbau, Hörsaal 21",
        "Mikro II · Vorlesung · läuft bis 12:45 · Kupferbau, Hörsaal 24",
        "Global Strategy · Seminar · heute · 14:00–16:00 · Brechtbau, Raum 037",
        "Mi Makro II Raum geändert",
      ),
      ...tap("Mathe · Vorlesung"),
      ...expect("Montag, 16. November · heute", "Zum Modul"),
    ],
  },
  {
    id: "heute-next-cancelled",
    covers: ["heute-next"],
    page: day("2026-11-17", "07:30"),
    steps: () =>
      expect(
        "Jahresabschluss · Vorlesung · fällt aus · heute · 08:00–10:00",
        "Makro II · Vorlesung · heute · 12:15–13:45 · Kupferbau, Hörsaal 24",
      ),
  },
  {
    id: "heute-next-moved",
    covers: ["heute-next"],
    page: day("2026-11-18", "09:00"),
    steps: () =>
      expect(
        "Makro II · Vorlesung · Raum geändert · heute · 10:00–12:00 · Kupferbau, Hörsaal 25 statt Neue Aula, Hörsaal 10",
        "Makro II · Vorlesung · fällt aus · heute · 12:15–13:45",
      ),
  },
  {
    // Friday evening: the next class is Monday's, and says so.
    id: "heute-next-weekend",
    covers: ["heute-next"],
    page: day("2026-11-20", "20:00"),
    steps: () => expect("Montag 10:00", "Mathe · Vorlesung · in 3 Tagen · 10:00–12:00"),
  },
  {
    // The break counts its days; the classes of the day it goes on aren't listed as if they came next.
    id: "heute-break",
    covers: ["heute-next"],
    page: day("2026-12-24", "10:00"),
    steps: () => [
      ...expect("Weihnachtspause", "07.01.", "Abgabe Übungsblatt 4", "Klausur Global Strategy"),
      ...gone("Als Nächstes"),
    ],
  },
  {
    id: "heute-next-exam",
    covers: ["heute-next"],
    page: day("2027-02-08", "08:30"),
    steps: () => expect("in 3:30 Std.", "Klausur S100 Mathe · heute · 12:00–13:30"),
  },
  {
    // Exams not registered, and tomorrow's test, which the next exam hides otherwise.
    id: "heute-next-registration",
    covers: ["heute-registration", "heute-next"],
    page: day("2027-01-14", "09:00"),
    steps: () => [
      ...expect(
        "Quant. Methoden · Vorlesung · läuft bis 10:00",
        "Quant. Methoden · Übung · Gruppe 4 · fällt aus · je nach Gruppe",
        "Zwischentest 3 S100 Mathe",
      ),
      ...aria('button "4 Prüfungen nicht angemeldet, noch 4 Tage"'),
      ...tap("4 Prüfungen nicht angemeldet, noch 4 Tage"),
      ...expect("4 Prüfungen nicht angemeldet · noch 4 Tage"),
    ],
  },
  {
    id: "heute-registration-offline",
    covers: ["heute-registration", "heute-data-age"],
    page: [...day("2027-01-14", "10:00"), "--network", "offline"],
    steps: () => [
      ...expect("Keine Verbindung · Stand 10:00"),
      ...aria('button "4 Prüfungen nicht angemeldet, noch 4 Tage"'),
    ],
  },
  {
    id: "heute-session",
    covers: ["heute-week", "heute-session", "heute-session-actions"],
    page: monday("14:00"),
    steps: (look) => [
      ...week(look),
      ...tap("B180 Jahresabschluss, Vorlesung, 08:00 bis 10:00"),
      ...expect("Dienstag, 17. November · morgen", "Zum Modul"),
    ],
  },
  {
    id: "heute-groups",
    covers: ["heute-groups"],
    page: monday("14:00"),
    steps: (look) => [
      ...week(look),
      ...tap("Übungsgruppe wählen (3)"),
      ...expect("Jahresabschluss Tutorium", "Global Strategy Übung", "Quant. Methoden Übung"),
      ...tap("Global Strategy Übung"),
      ...expect("Wähle deine Gruppe, dann zeigt deine Woche nur sie."),
    ],
  },
  {
    // Without the login and before any data: the way to the login, no "keine", no card about documents that aren't there.
    id: "heute-no-login",
    covers: ["heute-login", "heute-missing-data"],
    page: [...monday("14:00"), "--no-demo"],
    before: [...tap("Los geht"), ...ecoba, ...next(4), ...tap("Später")],
    steps: () => [
      ...expect("Mit der Uni verbinden", "Noch nicht geladen", "Fristen sind noch nicht geladen."),
      ...gone("Frag Claude oder ChatGPT", "Keine"),
      ...aria('button "Uni-Login eintragen"'),
      "--tap-exact",
      "Später",
      ...gone("Mit der Uni verbinden"),
    ],
  },
  {
    // Offline since yesterday: the page says from when it is.
    id: "heute-offline-old",
    covers: ["heute-data-age"],
    page: [...monday("18:00"), "--network", "offline"],
    steps: () => [
      ...expect("Keine Verbindung · Stand 18:00", "morgen 08:00"),
      "--clock",
      "50400000",
      ...expect("Keine Verbindung · Stand gestern, 18:00", "17. November"),
    ],
  },
].flatMap(everyLook);

export const todayLookJourneys = [
  ...PHONE,
  {
    // The eight days with invented data: another day and another design in their place, then back to the student's own page.
    id: "heute-beispieltage",
    area: "heute",
    covers: ["heute-next"],
    args: [
      ...monday("14:00"),
      ...IPHONE,
      ...nav("Mehr"),
      ...tap("Beispieltage (Test)"),
      ...expect("Tag 1 von 8", "Global Strategy · Seminar · läuft bis 16:00 · Brechtbau, Raum 037"),
      // Its links lead nowhere: the pages behind them show the student's own data.
      ...tap("Global Strategy · Seminar"),
      ...expect("Tag 1 von 8"),
      ...gone("Zum Modul"),
      "--tap-exact",
      "Nächster Tag",
      ...expect("Tag 2 von 8", "Raum geändert"),
      "--role",
      "tab",
      "--tap-exact",
      "Wandtafel",
      ...expect("Ganzer Stundenplan"),
      "--tap-exact",
      "Zurück",
      ...expect("Beispieltage (Test)"),
      ...nav("Heute"),
      ...expect("Global Strategy · Seminar · läuft bis 16:00 · Brechtbau, Raum 037"),
      ...gone("Ganzer Stundenplan"),
    ],
  },
];
