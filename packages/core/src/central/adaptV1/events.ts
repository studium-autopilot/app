/**
 * `termine.json` v1 entries → `StudyEvent`. v1 hides facts in prose: times and registration windows in `ort`, and the kind of an
 * entry in its title (interim test, resit, Orientierungsprüfung, cancelled, a to-do of looking something up). This is the one place that reads them; a v2 of the
 * contract would publish them as fields.
 */
import type { EventCategory, EventTopic, StudyEvent } from "../../events/types";
import type { IsoDate } from "../../time/isoDate";
import { nextSemester, semesterOfDate } from "../../study/semester/semesterName";
import type { V1Topic } from "../fields";
import { V1_WEEKDAYS } from "../schemas/courses";
import type { V1Event, V1EventCategory } from "../schemas/events";
import { COURSE_KIND } from "./courses";
import { parsePlace, type PlaceParts } from "./placeText";

const CATEGORY: Readonly<Record<V1EventCategory, EventCategory>> = {
  Semester: "semester",
  Vorlesungsfrei: "lectureFree",
  Prüfung: "exam",
  Frist: "deadline",
  Einführung: "introduction",
  Lehre: "teaching",
  Fachschaft: "studentCouncil",
  Veranstaltung: "event",
};

/** `thema` → the glossary identifier (events and offers). */
export const TOPIC: Readonly<Record<V1Topic, EventTopic>> = {
  pflicht: "required",
  kurse: "courses",
  karriere: "career",
  "stipendien-ausland": "scholarshipsAbroad",
  initiativen: "initiatives",
  freizeit: "leisure",
  engagement: "engagement",
  studien: "studies",
};

const INTERIM_TEST = /zwischen-?test/i;
const RESIT = /nachhol/i;
const VOLUNTARY = /\(freiwillig\)/i;
const CANCELLED = /\((?:abgesagt|entfällt|fällt aus)\)/i;
const ORIENTATION_EXAM = /orientierungspr/i;
/** Registration and course enrolment ("Anmeldung", "Belegfrist", "Belegungszeitraum"), not de-registration ("Abmeldung"). */
const REGISTRATION = /anmeld|beleg|einschreib/i;
const OPENS = /start|beginn/i;
const EXAM_REGISTRATION = /prüfung/i;
/**
 * A title that ends in a verb of looking something up ("Prüfungstermine SS 2027 prüfen"), remarks in brackets aside: an
 * instruction, not a deadline. Lower case only, as German writes the infinitive ("Prüfen" would be a noun). Verbs of handing
 * something in ("einreichen", "anmelden", "eintragen") name real deadlines and stay deadlines.
 */
const LOOK_UP =
  /\s(?:\p{Ll}*prüfen|nachsehen|nachschauen|ansehen|anschauen|heraussuchen|checken|kontrollieren)(?:\s*\([^)]*\))*$/u;
/** A window of the Prüfungsamt's plan: its exam's id with `-anmeldung` (`FORMAT.md` › Erzeugte Prüfungstermine). */
const PLAN_WINDOW = /^central:(pruefungsplan-.+-(?:ht|nt))-anmeldung$/;

/**
 * The id of the exam a central registration window of the Prüfungsamt's plan is for. The id is the only place v1 names it: the
 * title repeats the plan's course title, which a module with two exams (B321) needs, but only the id is promised to stay.
 */
export function planExamId(event: Pick<StudyEvent, "id">): string | undefined {
  const match = PLAN_WINDOW.exec(event.id);
  return match ? `central:${match[1]}` : undefined;
}

export function adaptEvents(entries: readonly V1Event[]): StudyEvent[] {
  return entries.map(adaptEvent);
}

export function adaptEvent(entry: V1Event): StudyEvent {
  const category = CATEGORY[entry.kategorie];
  const place = parsePlace(entry.ort ?? "", entry.datum);
  // "bis 02.03., 13:00" closes a multi-day entry; without `bis` it still names the last day.
  const lastDay = place.until && place.until.date > entry.datum ? place.until : undefined;
  const end = entry.bis ?? lastDay?.date;
  // A lone "bis 12:00" on a multi-day entry is the time on its last day ("Abgabe Tutoriumsblatt", 22.–24.11.): read as the
  // start, the 12:00 belonged to the first day and the reminders named no time.
  const closesAtEnd =
    !entry.uhrzeit &&
    end !== undefined &&
    end > entry.datum &&
    place.closesMinute !== undefined &&
    place.startMinute === place.closesMinute &&
    place.endMinute === undefined;
  const startMinute = entry.uhrzeit?.start ?? (closesAtEnd ? undefined : place.startMinute);
  const endMinute = entry.uhrzeit
    ? entry.uhrzeit.end
    : closesAtEnd
      ? place.closesMinute
      : (place.endMinute ?? (end && end === lastDay?.date ? lastDay.minute : undefined));
  const registration = registrationOf(entry, category, place, startMinute);
  const enrollsIn = registration?.kind === "course" ? courseOf(entry) : undefined;
  const cohort = category === "deadline" && ORIENTATION_EXAM.test(entry.titel) ? cohortOf(entry.datum) : undefined;
  // An entry with its own end ("bis 31.05., 12:00") closes something, whatever its verb, and keeps a period's reminders.
  const lookUp = category === "deadline" && !registration && !entry.bis && LOOK_UP.test(entry.titel);
  // For one weekday's parallel groups of the module (`fuer`); without a module it names no groups and reaches everyone.
  const forGroups =
    entry.fuer && entry.code
      ? { kind: COURSE_KIND[entry.fuer.art], weekday: V1_WEEKDAYS.indexOf(entry.fuer.tag) + 1 }
      : undefined;
  const sourceUrl = entry.quelle_url;

  return {
    id: `central:${entry.id}`,
    source: "central",
    title: entry.titel,
    category,
    start: entry.datum,
    ...(startMinute !== undefined ? { startMinute } : {}),
    ...(end ? { end } : {}),
    ...(endMinute !== undefined ? { endMinute } : {}),
    ...(place.place ? { place: place.place } : {}),
    ...(entry.info ? { info: entry.info } : {}),
    ...(entry.code ? { moduleCode: entry.code } : {}),
    ...(entry.gruppe ? { groupId: entry.gruppe } : {}),
    ...(entry.thema ? { topic: TOPIC[entry.thema] } : {}),
    // Key-skill courses (`bereich`) are open to everyone and voluntary.
    optional: entry.bereich !== undefined || VOLUNTARY.test(entry.titel),
    // An unofficial date is never more than an estimate, whatever its status says.
    estimated: entry.status === "geschätzt" || entry.inoffiziell,
    ...(entry.inoffiziell ? { unofficial: true as const } : {}),
    ...(lookUp ? { lookUp: true as const } : {}),
    resit: (category === "exam" || category === "deadline") && RESIT.test(entry.titel),
    interimTest: category === "exam" && INTERIM_TEST.test(entry.titel),
    ...(registration ? { registration } : {}),
    ...(enrollsIn ? { enrollsIn } : {}),
    ...(forGroups ? { forGroups } : {}),
    ...(cohort ? { orientationCohort: cohort } : {}),
    ...(sourceUrl ? { sourceUrl } : {}),
    ...(entry.quelle_text ? { sourceText: entry.quelle_text } : {}),
    ...(entry.geprueft ? { checkedOn: entry.geprueft } : {}),
    cancelled: CANCELLED.test(entry.titel),
  };
}

/**
 * The registration window, from the most explicit statement down:
 * 1. "bis 25.10., 23:59" in `ort`: the window runs from the event's day (from "ab 16:00" on) to that day; on the event's own
 *    day it opens only with "ab 10:00" ("ab 10:00 · bis 10.03., 16:00"), else that is the day's deadline.
 * 2. A registration entry with `bis`: the window is the entry's range.
 * 3. A registration entry with "ab 10:00 · bis 16:00": open those hours of its day.
 * 4. A registration entry with "ab 18:00" or "…start"/"Beginn…" in its title: it opens on its day.
 * 5. Any other registration entry: it closes on its day ("Anmeldeschluss … bis 12:00").
 * Other entries only get one when `ort` says "Anmeldung bis 15.11.".
 */
function registrationOf(
  entry: V1Event,
  category: EventCategory,
  place: PlaceParts,
  startMinute: number | undefined,
): StudyEvent["registration"] {
  const isRegistration = category === "deadline" && REGISTRATION.test(entry.titel) && !/abmeld/i.test(entry.titel);
  // Exam registration (Prüfungsanmeldung) or a course, group or language-course place.
  const kind: "exam" | "course" | undefined = isRegistration
    ? EXAM_REGISTRATION.test(entry.titel)
      ? "exam"
      : "course"
    : undefined;
  const from = (minute: number | undefined) => ({
    ...(kind ? { kind } : {}),
    from: entry.datum,
    ...(minute !== undefined ? { fromMinute: minute } : {}),
  });
  const until = (date: IsoDate, minute: number | undefined) => ({
    ...(kind ? { kind } : {}),
    until: date,
    ...(minute !== undefined ? { untilMinute: minute } : {}),
  });

  if (isRegistration && place.until) {
    const opens = place.until.date > entry.datum || place.opens;
    return {
      ...(opens ? from(place.opens ? startMinute : undefined) : {}),
      ...until(place.until.date, place.until.minute),
    };
  }
  if (isRegistration && entry.bis)
    return { ...from(place.opens ? startMinute : undefined), ...until(entry.bis, place.closesMinute) };
  const hours =
    place.opens && startMinute !== undefined && place.closesMinute !== undefined && place.closesMinute > startMinute;
  if (isRegistration && hours) return { ...from(startMinute), ...until(entry.datum, place.closesMinute) };
  if (isRegistration && (place.opens || (OPENS.test(entry.titel) && place.closesMinute === undefined)))
    return from(startMinute);
  if (isRegistration) return until(entry.datum, place.closesMinute ?? startMinute);
  if (place.registrationUntil) return until(place.registrationUntil.date, place.registrationUntil.minute);
  return undefined;
}

/**
 * The Alma course of an enrollment date the export writes for a course whose window no series carries: "Belegfrist <Code>
 * <Titel>", a group's own window with "(Gruppe <Name>)" (`FORMAT.md`). Its semester is the entry's `semester`, the Alma page's:
 * the dates can't tell it, since an SS window may be open in February and March.
 */
function courseOf(entry: V1Event): StudyEvent["enrollsIn"] {
  if (!entry.code) return undefined;
  const title = new RegExp(`^Belegfrist ${entry.code} (.+?)(?: \\(Gruppe [^)]*\\))?$`).exec(entry.titel)?.[1];
  // Exports before 17.11.2026 have no `semester`: then the one the window closes in, as Alma's windows did that day.
  return title ? { semester: entry.semester ?? semesterOfDate(entry.bis ?? entry.datum), title } : undefined;
}

/**
 * The Orientierungsprüfung deadline is the end of the fourth study semester, so it belongs to students who started three
 * semesters before the one it falls in (30.09.2028, end of SS 2028 → started WS 2026/27).
 */
function cohortOf(date: IsoDate): string {
  return nextSemester(semesterOfDate(date), -3);
}
