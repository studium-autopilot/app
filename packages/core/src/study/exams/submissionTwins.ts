/**
 * One submission from two sources: a central deadline of a module ("B110 BWL: Abgabe Tutoriumsblatt III", the public title the
 * export maintains) and the student's ILIAS submission of that module due the same day at the same time. Each rang on its own,
 * so the lock screen told one deadline twice, once as "Abgabe 3 in B110" and once by the central title (finding 6, 23.11.). Exams
 * are merged the same way (`allExams`). A deadline is one module, day and time; only a pair counts, since two submissions of
 * ILIAS or two central dates under one key may be two things, and then none of them is paired. A date without a time names
 * nothing to match by. Module, day and time alone would make a central "Abmeldung von der Klausur" or "Abgabe Teamblatt IV" the
 * twin of ILIAS's sheet 5, and a tick on the central one would silence a sheet still due: the central title must name a
 * submission, and both titles name the same sheet number, or neither names one.
 */
import type { EventState, StudyEvent } from "../../events/types";
import { unsureSiblings } from "../../sources/groupDates";
import { isPeerFeedback, submissionNumber } from "../../sources/iliasDeadlines";
import { eventStateOf, lastDay } from "./relevance";
import { isMandatory } from "./reminders";

/** ILIAS writes the end of a day as 24:00 (`iliasCalendar`), the central data as "bis 23:59": one time. */
const END_OF_DAY = 23 * 60 + 59;

/** A central title that names a hand-in ("Abgabe", "Teamblatt", "Hausarbeit"), not a registration of it ("Abmeldung"). */
const SUBMISSION =
  /abgabe|abgeben|einreich|blatt|zettel|hausaufgabe|(?:haus|seminar|projekt|term)arbeit|ausarbeitung|essay|assignment|homework|sheet/i;
const REGISTRATION = /(?:an|ab)meld|rücktritt|ruecktritt/i;

/** The Roman numerals I–XXX, which titles use for sheets ("Tutoriumsblatt III", centrally and in ILIAS): numeral → number. */
const ROMAN = new Map(
  Array.from({ length: 30 }, (_, i) => {
    const n = i + 1;
    const tens = "X".repeat(Math.floor(n / 10));
    const ones = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX"][n % 10] ?? "";
    return [tens + ones, n] as const;
  }),
);

/** The sheet a title numbers, Roman numerals included ("Teamblatt IV" is 4), else null. */
function sheetNumber(event: StudyEvent): number | null {
  return submissionNumber(event.title.replace(/\b[IVX]{1,6}\b/g, (numeral) => String(ROMAN.get(numeral) ?? numeral)));
}

/**
 * Which half of a pair an event can be: a central deadline of a module (not a window) that names a submission, or an ILIAS
 * submission. Only a mandatory (Pflicht) central date pairs: a voluntary one's tick, or one of another topic's, would end the
 * mandatory ILIAS reminder. Nor does a to-do (`lookUp`, "Korrektur Tutoriumsblatt II ansehen"): nothing closes then, and as the
 * pair's name it would ring the sheet as one "Erinnerung" at the moment it is due.
 */
function sideOf(event: StudyEvent): "central" | "ilias" | null {
  if (event.category !== "deadline" || event.moduleCode === undefined || event.cancelled) return null;
  if (event.source === "ilias") return isPeerFeedback(event) ? null : "ilias";
  if (event.source !== "central" || event.registration !== undefined || event.course !== undefined) return null;
  if (event.lookUp || !isMandatory(event)) return null;
  return SUBMISSION.test(event.title) && !REGISTRATION.test(event.title) ? "central" : null;
}

/**
 * Whether two halves may be one sheet: both titles name the same number, or neither names one. A title whose number
 * `sheetNumber` can't read ("Problem Set 4", "Quiz 4"), on either side, may be another sheet than the other side's, so each
 * rings on its own: two reminders for one sheet rather than a tick that silences another.
 */
function sameSheet(central: StudyEvent, ilias: StudyEvent): boolean {
  return sheetNumber(central) === sheetNumber(ilias);
}

/** The time a deadline is due, as the reminders count it: a period's end, else its own time. */
function dueMinute(event: StudyEvent): number | undefined {
  return lastDay(event) > event.start ? event.endMinute : event.startMinute;
}

/** Each paired event's other half, both ways round (an event's id → its twin). */
export function submissionTwins(events: readonly StudyEvent[]): ReadonlyMap<string, StudyEvent> {
  const byKey = new Map<string, { central: StudyEvent[]; ilias: StudyEvent[] }>();
  for (const event of events) {
    const side = sideOf(event);
    const minute = dueMinute(event);
    if (side === null || minute === undefined) continue;
    const key = `${event.moduleCode}|${lastDay(event)}|${Math.min(minute, END_OF_DAY)}`;
    const halves = byKey.get(key) ?? { central: [], ilias: [] };
    halves[side].push(event);
    byKey.set(key, halves);
  }
  const twins = new Map<string, StudyEvent>();
  for (const { central, ilias } of byKey.values()) {
    const [one] = central;
    const [other] = ilias;
    if (central.length !== 1 || ilias.length !== 1 || !one || !other || !sameSheet(one, other)) continue;
    twins.set(one.id, other);
    twins.set(other.id, one);
  }
  return twins;
}

/**
 * The other entries among `events` of an event's submission: its twin, and while the student's group isn't known the sheet's
 * other weekdays' dates (`unsureSiblings`, central "Tutorium Di", "Mi", "Do") with their twins. One tick counts for all of them.
 */
export function sameSubmission(events: readonly StudyEvent[]): (event: StudyEvent) => StudyEvent[] {
  const twins = submissionTwins(events);
  const siblings = unsureSiblings(events);
  return (event) => {
    const twin = twins.get(event.id);
    const dates = [event, ...(siblings.get(event.id) ?? []), ...(twin ? (siblings.get(twin.id) ?? []) : [])];
    const all = new Map(
      [...dates, ...dates.map((date) => twins.get(date.id))].flatMap((other) =>
        other ? [[other.id, other] as const] : [],
      ),
    );
    all.delete(event.id);
    return [...all.values()];
  };
}

/**
 * Whether an event is ticked off: itself, or another entry of its submission among `events` (`sameSubmission`). One submission
 * is one tick: ticked in ILIAS's row, the central one rang on ("Frist morgen" for a sheet handed in).
 */
export function doneWithTwin(
  events: readonly StudyEvent[],
  states: readonly EventState[],
): (event: StudyEvent) => boolean {
  const same = sameSubmission(events);
  const done = (event: StudyEvent) => eventStateOf(states, event.id)?.done === true;
  return (event) => done(event) || same(event).some(done);
}

/**
 * The half that names the pair where both would ring: the central one, whose title may stand on the lock screen (ILIAS's never
 * does), unless it is only the cohort's word (`unofficial`), which ILIAS's official date makes moot.
 */
export function namesSubmission(event: StudyEvent, twin: StudyEvent): boolean {
  const [central, ilias] = event.source === "central" ? [event, twin] : [twin, event];
  return event === (central.unofficial ? ilias : central);
}
