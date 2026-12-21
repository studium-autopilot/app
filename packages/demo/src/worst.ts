/**
 * The worst case (docs/demo.md › Worst case): the demo with the longest and hardest texts real data brings, for the web
 * harness's text-fit sweep (`web-shot.mjs --fit --demo worst`). Only the web harness selects it (`saDemo=worst`); App Review and
 * the screenshots see the normal demo. Everything of the normal demo stays and these come on top:
 * - a first name: three words by default, else long, two words, hyphenated, in Arabic or in Hebrew letters;
 * - the longest real titles of the central dates (a deadline and two events) cloned to the coming days, the longest real room
 *   and course title of the central timetable on an own date, a session series in Alma and a to-do as long;
 * - an exam of the catalog's longest module title, still ahead, so its row on Prüfungen carries the longest title;
 * - the semester calendar's longest day-off names in the coming fortnight: Christi Himmelfahrt, Ostermontag, Fronleichnam and
 *   Tag der Arbeit (as days off of their kind, named by the app as the university does).
 * Lengths are those of the central snapshot of 10.11.2026 (`data/central-v1/`); the texts are public course titles and rooms or
 * invented, the names invented first names, no person.
 */
import {
  addDays,
  isIsoDate,
  toDayNumber,
  type IsoDate,
  type SemesterCalendar,
  type StudyEvent,
  type Todo,
} from "@studium-autopilot/core";
import type { DemoUserData } from "./student/userData";

/** The worst case's first names by their suffix in `saDemo` (`worst` alone is `three`). */
export const WORST_FIRST_NAMES = {
  three: "Maria Johanna Katharina",
  long: "Christophorus",
  two: "Johanna Friederike",
  hyphen: "Marie-Christine",
  arabic: "عبد الرحمن",
  hebrew: "אביגיל רות",
} as const;

/** The longest course title (73 letters) and room (69) of the central timetable, WS 2026/27. */
export const WORST_COURSE = "Tutorial on Quantitative Methods in Economics and Business Administration";
export const WORST_ROOM = "Hörsaal 7 (Alte Archäologie - ESSC (Exchange Student Service Center))";
/** As long as the longest central titles (about 110 letters), invented. */
const WORST_TODO =
  "Literaturverzeichnis der Seminararbeit nach den Zitierrichtlinien des Lehrstuhls überarbeiten und als PDF hochladen";
/** The longest module title of the EcoBA catalog (82 letters), PO 2023. */
export const WORST_EXAM_MODULE = {
  code: "B340A",
  title: "Organisation - Grundlagen: Entscheidungs-, Informations- und Organisationsprobleme",
} as const;
const WORST_DEADLINE =
  "Abgabe der Fallstudie Unternehmensbewertung (Gruppenarbeit, höchstens zwanzig Seiten, Vorlage aus dem Kursordner)";

/**
 * The demo student with the worst case's first name, a to-do and three dates as long as real ones get. The exam lies after the
 * normal demo's (B180 and S100) on every date the map runs, so Heute's next exam stays theirs.
 */
export function worstUserData(data: DemoUserData, today: IsoDate, firstName: string): DemoUserData {
  const own = (
    id: string,
    fields: Omit<StudyEvent, "id" | "source" | "optional" | "estimated" | "resit" | "interimTest" | "cancelled">,
  ): StudyEvent => ({
    id: `own:${id}`,
    source: "own",
    optional: false,
    estimated: false,
    resit: false,
    interimTest: false,
    cancelled: false,
    ...fields,
  });
  const todo: Todo = {
    id: "demo-worst-todo",
    text: WORST_TODO,
    moduleCode: "S220",
    due: addDays(today, 1),
    done: false,
  };
  return {
    ...data,
    profile: { ...data.profile, firstName },
    todos: [todo, ...data.todos],
    events: [
      ...data.events,
      own("demo-worst-deadline", {
        title: WORST_DEADLINE,
        category: "deadline",
        moduleCode: "B290",
        start: addDays(today, 1),
        startMinute: 720,
      }),
      own("demo-worst-exam", {
        title: `Klausur ${WORST_EXAM_MODULE.code} ${WORST_EXAM_MODULE.title}`,
        category: "exam",
        moduleCode: WORST_EXAM_MODULE.code,
        start: addDays(today, 90),
        startMinute: 600,
        endMinute: 720,
      }),
      own("demo-worst-event", {
        title: `Fragestunde ${WORST_COURSE}`,
        category: "event",
        start: addDays(today, 3),
        startMinute: 960,
        endMinute: 1050,
        place: WORST_ROOM,
      }),
    ],
  };
}

/** The Alma series of the worst case: the longest course title, without a module code (so the week names it by its title). */
export const WORST_SERIES = {
  uid: "worst-t",
  summary: WORST_COURSE,
  category: "Tutorium",
  weekday: 4,
  startMinute: 960,
  endMinute: 1080,
  room: WORST_ROOM,
} as const;

/** Days off of the longest names, in the coming fortnight of the semester that holds today. */
export function worstCalendar(calendar: SemesterCalendar, today: IsoDate): SemesterCalendar {
  const days = [
    { kind: "ascension", date: addDays(today, 2) },
    { kind: "easterMonday", date: addDays(today, 4) },
    { kind: "corpusChristi", date: addDays(today, 9) },
    { kind: "labourDay", date: addDays(today, 11) },
  ] as const;
  return {
    ...calendar,
    semesters: calendar.semesters.map((semester) =>
      semester.start <= today && today <= semester.end
        ? { ...semester, daysOff: [...semester.daysOff, ...days.map((day) => ({ ...day, estimated: false }))] }
        : semester,
    ),
  };
}

interface CentralDate {
  id: string;
  titel: string;
  datum: string;
  bis?: string;
  kategorie: string;
}

/**
 * The central `termine.json` with copies of its longest deadline and its two longest events moved to the coming days (ids
 * prefixed `worst-`); any other file, or one of another shape, unchanged.
 */
export function worstCentralFile(name: string, json: unknown, today: IsoDate): unknown {
  const file = json as { termine?: CentralDate[] } | null;
  const dates = file?.termine;
  if (name !== "termine.json" || !Array.isArray(dates)) return json;
  const longest = (category: string) =>
    dates.filter((t) => t.kategorie === category).sort((a, b) => b.titel.length - a.titel.length);
  const picked = [...longest("Frist").slice(0, 1), ...longest("Veranstaltung").slice(0, 2)];
  const moved = picked.map((entry, index) => {
    const datum = addDays(today, 1 + 2 * index);
    const span =
      isIsoDate(entry.bis) && isIsoDate(entry.datum) ? toDayNumber(entry.bis) - toDayNumber(entry.datum) : null;
    return { ...entry, id: `worst-${entry.id}`, datum, ...(span !== null ? { bis: addDays(datum, span) } : {}) };
  });
  return { ...file, termine: [...dates, ...moved] };
}
