/**
 * The edge case's central data (docs/demo.md › Edge case): the snapshot of 10.11.2026 with what it lacks to show the rarer states,
 * every entry invented and its id prefixed `edge-`:
 * - the manifest's notice (`EDGE_NOTICE`, the app puts it on the manifest it reads);
 * - `termine.json`: a check date (`geprueft`) on the Poetik-Dozentur; one B180 sheet due per tutorial weekday (`fuer`, Di, Mi and
 *   Do, from the Sunday ending this week), whose group the demo student hasn't picked; S100's sheet 4 as a central deadline on
 *   ILIAS's day and time (one submission from two sources); a resit exam of S100 in the Nachholtermin of WS 2026/27;
 * - `angebote.json`: a talk on Fr 20.11.2026 whose registration names only its opening, Fr 13.11.;
 * - `kapitel.json`: a chapter list for E210 in today's semester, one chapter with an interim test, one without slides, lecture
 *   or link.
 * Dates hang on today, but the resit exam and the talk: fixed in the snapshot's semester, as its own dates are, so a later
 * `--date` shows them past.
 */
import { addDays, mondayOf, semesterOfDate, type IsoDate } from "@studium-autopilot/core";

/** The manifest's `hinweis`, as the central data's maintainers would write it. */
export const EDGE_NOTICE =
  "ILIAS zeigt Kurstermine seit dem Update anders an: Einzelne Termine können fehlen, ein Fix kommt.";

/** The entry that gets a check date, and the day it says. */
export const EDGE_CHECKED = { id: "2026-11-16-tuebinger-poetik-dozentur", geprueft: "2026-11-12T08:30:00Z" } as const;

const B180_SHEET = "B180 Jahresabschluss: Abgabe Übungsblatt 5";

function edgeDates(today: IsoDate): Record<string, unknown>[] {
  const sunday = addDays(mondayOf(today), 6);
  const sheet = (tag: "Di" | "Mi" | "Do", offset: number) => ({
    id: `edge-b180-blatt-5-${tag.toLowerCase()}`,
    titel: `${B180_SHEET} (Tutorium ${tag})`,
    datum: addDays(sunday, offset),
    ort: "bis 12:00 · ILIAS-Kurs B180",
    kategorie: "Frist",
    status: "geschätzt",
    code: "B180",
    thema: "pflicht",
    fuer: { art: "Tutorium", tag },
  });
  return [
    sheet("Di", 0),
    sheet("Mi", 1),
    sheet("Do", 2),
    {
      id: "edge-s100-blatt-4",
      titel: "S100 Mathe: Abgabe Übungsblatt 4",
      datum: addDays(today, 2),
      ort: "bis 12:00 · ILIAS-Kurs S100",
      kategorie: "Frist",
      status: "offiziell",
      code: "S100",
      thema: "pflicht",
    },
    {
      id: "edge-2027-03-31-nachholklausur-s100-mathe",
      titel: "Nachholklausur S100 Mathe",
      datum: "2027-03-31",
      ort: "12:00–13:30 · Raum folgt",
      kategorie: "Prüfung",
      status: "offiziell",
      code: "S100",
      thema: "pflicht",
    },
  ];
}

const EDGE_TALK = {
  id: "edge-vortrag-maerkte",
  kategorie: "vortrag",
  reihe: "Vorträge am Fachbereich",
  titel: "Wie Märkte Vertrauen schaffen: Ökonomie der Reputation",
  datum: "2026-11-20",
  von: "18:15",
  ort: "Hörsaal 21, Kupferbau, Hölderlinstr. 5",
  url: "https://uni-tuebingen.de/universitaet/campusleben/veranstaltungen/veranstaltungskalender/",
  anmeldung: { ab: "2026-11-13" },
  gruppe: "fachbereich",
  thema: "karriere",
} as const;

/** E210's chapters: 2 has an interim test in ten days, 4 has no slides, lecture date or link yet ("Folien fehlen noch"). */
function edgeChapters(today: IsoDate): Record<string, unknown> {
  return {
    code: "E210",
    semester: semesterOfDate(today),
    quelle: "Vorlesungsplan im ILIAS-Kurs E210",
    kapitel: [
      { nr: "1", titel: "Entscheidungen unter Unsicherheit", seiten: 40, folien: 1, vorlesung: addDays(today, -14) },
      {
        nr: "2",
        titel: "Spieltheorie: Nash-Gleichgewicht",
        seiten: 36,
        folien: 2,
        vorlesung: addDays(today, -7),
        zwischentest: addDays(today, 10),
      },
      { nr: "3", titel: "Allgemeines Gleichgewicht", seiten: 30, folien: 3, vorlesung: addDays(today, 7) },
      { nr: "4", titel: "Externe Effekte und öffentliche Güter", seiten: 28 },
    ],
  };
}

/** A central file as the edge case has it; any other file, or one of another shape, unchanged. */
export function edgeCentralFile(name: string, json: unknown, today: IsoDate): unknown {
  const file = json as Record<string, unknown> | null;
  const list = (key: string) => (file && Array.isArray(file[key]) ? (file[key] as Record<string, unknown>[]) : null);
  const dates = name === "termine.json" ? list("termine") : null;
  if (dates) {
    const checked = dates.map((entry) =>
      entry.id === EDGE_CHECKED.id ? { ...entry, geprueft: EDGE_CHECKED.geprueft } : entry,
    );
    return { ...file, termine: [...checked, ...edgeDates(today)] };
  }
  const offers = name === "angebote.json" ? list("angebote") : null;
  if (offers) return { ...file, angebote: [...offers, EDGE_TALK] };
  const chapters = name === "kapitel.json" ? list("module") : null;
  if (chapters) return { ...file, module: [...chapters, edgeChapters(today)] };
  return json;
}
