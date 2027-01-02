/**
 * The only German text of the data layer: what local notifications say on the lock screen. Anyone near the phone reads along,
 * so a title appears only where `lockScreenTitle` allows it (central and own entries); everything else is the kind and the
 * module code, plus the sheet number for ILIAS submissions ("Abgabe 3 in B110 morgen, 12:00"), a registered exam's last day to
 * withdraw ("Prüfung in B180 in 7 Tagen, 09:00 · abmelden bis Fr 29.01.", "Prüfung in 9 Tagen" when that day moved it), and a course's registration
 * window names the course by code and kind ("Anmeldung offen", "B260 Seminar: ab heute"). Course and assignment titles never appear, nor
 * rooms or ILIAS's titles in a change ("B180 Vorlesung fällt morgen aus", "S100: Kursseite geändert").
 */
import {
  daysBetween,
  formatClock,
  isPeerFeedback,
  lockScreenTitle,
  submissionNumber,
  toBerlin,
  type CourseKind,
  type IsoDate,
  type ModuleCode,
  type SessionChangeGroup,
  type StudyEvent,
} from "@studium-autopilot/core";
import { eventTitle } from "../screens/model/events";
import { count, COURSE_KIND_LABEL, distance, joinParts, plural, shortDate, timeRange } from "../ui/text";
import type { DateChange } from "./dateChanges";
import type { PlannedNotification } from "./notificationPlan";

export interface NotificationText {
  title: string;
  body: string;
}

const inModule = (word: string, code: ModuleCode | undefined) => (code ? `${word} in ${code}` : word);

/**
 * What the event is called on the lock screen. A title without "(freiwillig)", as the screens write it: only mandatory dates
 * ring, so the word could only come from the voluntary title of a row that rings for its mandatory twin ("X (freiwillig)" beside
 * "Anmeldefrist X"), and there it is wrong.
 */
export function eventLabel(event: StudyEvent): string {
  if (event.course) return courseName(event.moduleCode, event.course.kind);
  if (event.enrollsIn) return inModule("Belegfrist", event.moduleCode);
  if (lockScreenTitle(event) !== null) return eventTitle(event);
  if (event.source === "ilias") {
    if (isPeerFeedback(event)) return inModule("Feedback", event.moduleCode);
    const number = submissionNumber(event.title);
    return inModule(number === null ? "Abgabe" : `Abgabe ${number}`, event.moduleCode);
  }
  if (event.category === "exam") return inModule(event.interimTest ? "Zwischentest" : "Prüfung", event.moduleCode);
  return inModule("Frist", event.moduleCode);
}

const at = (minute: number | undefined) => (minute === undefined ? "" : `, ${formatClock(minute)}`);
/**
 * A deadline's time after its day: "morgen, 12:00". ILIAS's end of the day (minute 1440) is "heute bis 24:00": "heute, 24:00"
 * read as a moment. Not "Mitternacht", which after "morgen" could mean the night before it; never 23:59, which isn't the deadline.
 */
const due = (minute: number | undefined) => (minute === 24 * 60 ? " bis 24:00" : at(minute));
/** The entry's own title says "Anmeldung" ("Tutorien-Anmeldung B180 …"): the body doesn't again. */
const namesRegistration = (label: string) => /anmeld/i.test(label);
/** A window open on that one day: "nur morgen, bis 16:00". */
const onlyOn = (day: "morgen" | "heute", until: number | undefined) =>
  `nur ${day}${until === undefined ? "" : `, bis ${formatClock(until)}`}`;

export function notificationText(planned: PlannedNotification): NotificationText {
  const text = eventText(planned);
  // A date from the cohort's chat rings with its note, as every screen marks it: the lock screen has no ⓘ to tap.
  return planned.event.unofficial ? { ...text, body: `${text.body} (inoffiziell)` } : text;
}

function eventText(planned: PlannedNotification): NotificationText {
  const label = eventLabel(planned.event);
  const until = planned.until === undefined ? "" : dayFrom(planned.until, toBerlin(planned.at).date);
  switch (planned.kind) {
    case "deadline-open":
      return { title: "Frist läuft", body: `${label}: ab heute, bis ${until}${at(planned.minute)}` };
    case "deadline-week":
      return { title: "Frist endet in einer Woche", body: `${label}: bis ${until}${at(planned.minute)}` };
    case "registration-week":
      return { title: "Anmeldung endet in einer Woche", body: `${label}: bis ${until}${at(planned.minute)}` };
    case "deadline-eve":
      return { title: "Frist morgen", body: `${label} morgen${due(planned.minute)}` };
    case "deadline-day":
      return { title: "Frist heute", body: `${label} heute${due(planned.minute)}` };
    case "look-up-day":
      return { title: "Erinnerung", body: label };
    case "exam-week": {
      // Prüfungen's words ("abmelden bis Fr 29.01."), seen from the day it rings, which the last day to withdraw may have moved
      // earlier than a week before: then the title counts the days ("Prüfung in 9 Tagen"), never naming the exam.
      const day = toBerlin(planned.at).date;
      const ahead = distance(planned.event.start, day);
      return {
        title: daysBetween(day, planned.event.start) === 7 ? "Prüfung in einer Woche" : `Prüfung ${ahead}`,
        body: joinParts(
          `${label} ${ahead}${at(planned.minute)}`,
          planned.withdrawBy === undefined ? null : `abmelden bis ${dayFrom(planned.withdrawBy, day)}`,
        ),
      };
    }
    case "exam-eve":
      return { title: "Prüfung morgen", body: `${label} morgen${at(planned.minute)}` };
    case "registration-open":
      // The title says "Anmeldung", as every other window's reminder leaves it to its title ("…: bis morgen, 12:00").
      return { title: "Anmeldung offen", body: `${label}: ab heute` };
    case "registration-eve":
      return { title: "Anmeldung endet morgen", body: `${label}: bis morgen${at(planned.minute)}` };
    case "registration-one-day-eve":
      return { title: "Anmeldung nur morgen", body: `${label}: ${onlyOn("morgen", planned.minute)}` };
    case "registration-one-day":
      return { title: "Anmeldung nur heute", body: `${label}: ${onlyOn("heute", planned.minute)}` };
    case "registration-day":
      return { title: "Anmeldung endet heute", body: `${label}: bis heute${at(planned.minute)}` };
  }
}

/** One module folder's news after a background refresh. */
export interface NewDocumentsCount {
  moduleCode: ModuleCode | null;
  newDocuments: number;
  newVersions: number;
}

const newDocumentsWords = ({ newDocuments, newVersions }: NewDocumentsCount) =>
  newDocuments > 0
    ? count(newDocuments, "neue Unterlage", "neue Unterlagen")
    : count(newVersions, "neue Fassung", "neue Fassungen");

/**
 * After a background refresh, one notification for every folder with news: "3 neue Unterlagen in B110", or the version count
 * when only versions changed; for several modules a line each ("B110: 3 neue Unterlagen"). At the start of a semester one
 * notification per folder came six or eight at once.
 */
export function newDocumentsText(folders: readonly NewDocumentsCount[]): NotificationText {
  const documents = folders.some((folder) => folder.newDocuments > 0);
  const title = documents ? "Neue Unterlagen" : plural(folders.length, "Neue Fassung", "Neue Fassungen");
  const [only] = folders;
  if (only && folders.length === 1)
    return { title, body: `${newDocumentsWords(only)}${only.moduleCode ? ` in ${only.moduleCode}` : ""}` };
  return {
    title,
    body: lines(
      folders.map((folder) =>
        folder.moduleCode ? `${folder.moduleCode}: ${newDocumentsWords(folder)}` : newDocumentsWords(folder),
      ),
    ),
  };
}

/** A course on the lock screen: module code and kind ("B180 Vorlesung"), never its title. */
function courseName(code: ModuleCode | undefined, kind: CourseKind): string {
  return code ? (kind === "other" ? code : `${code} ${COURSE_KIND_LABEL[kind]}`) : COURSE_KIND_LABEL[kind];
}

/** The day a notification names, as seen on `today` (the day it rings): "heute", "morgen", "Mo 15.02.". */
function dayFrom(date: IsoDate, today: IsoDate): string {
  const days = daysBetween(today, date);
  return days === 0 ? "heute" : days === 1 ? "morgen" : shortDate(date, today);
}

/** "heute", "morgen", "am Do 19.11."; for several days "ab morgen". */
function onDay(dates: readonly IsoDate[], today: IsoDate): string {
  const first = dates[0] ?? today;
  const day = dayFrom(first, today);
  if (dates.length > 1) return `ab ${day}`;
  return day === "heute" || day === "morgen" ? day : `am ${day}`;
}

/** What changed in one course, in one line: "B180 Vorlesung fällt morgen aus", "S100 Übung ab Do 19.11.: Raum geändert". */
export function timetableChangeLine(group: SessionChangeGroup, today: IsoDate): string {
  const { first, dates } = group;
  const name = courseName(first.moduleCode, first.courseKind);
  const day = onDay(dates, today);
  const times = timeRange(first.after.startMinute, first.after.endMinute);
  switch (first.kind) {
    case "cancelled":
      return dates.length > 1 ? `${name} fällt ${dates.length}-mal aus, ${day}` : `${name} fällt ${day} aus`;
    case "reinstated":
      return `${name} findet ${day} doch statt, ${times}`;
    case "moved":
      return `${name} ${day}: ${first.room && first.time ? `Raum und Zeit geändert, ${times}` : first.room ? "Raum geändert" : `Zeit geändert, ${times}`}`;
    case "added":
      return dates.length > 1
        ? `${name}: ${count(dates.length, "neuer Termin", "neue Termine")} ${day}`
        : `${name}: neuer Termin ${day}, ${times}`;
  }
}

/** At most this many lines in one notification; the rest is counted. */
const LINES = 4;

function lines(all: readonly string[]): string {
  const rest = all.length - LINES;
  return [...all.slice(0, rest > 0 ? LINES - 1 : LINES), ...(rest > 0 ? [`und ${rest + 1} weitere`] : [])].join("\n");
}

/** After a refresh: the timetable's changes in one notification, a line per course and change. */
export function timetableChangesText(groups: readonly SessionChangeGroup[], today: IsoDate): NotificationText {
  const [only] = groups;
  let title = "Stundenplan geändert";
  if (only && groups.length === 1) {
    const { first } = only;
    title =
      first.kind === "cancelled"
        ? "Fällt aus"
        : first.kind === "reinstated"
          ? "Findet statt"
          : first.kind === "added"
            ? "Neuer Termin"
            : first.room && first.time
              ? "Raum und Zeit geändert"
              : first.room
                ? "Raum geändert"
                : "Zeit geändert";
  }
  return { title, body: lines(groups.map((group) => timetableChangeLine(group, today))) };
}

/** One module's (or one course's without a module) changes in ILIAS that a refresh found. */
export interface IliasChangeCount {
  moduleCode: ModuleCode | null;
  coursePage: number;
  /** Other page texts and descriptions. */
  text: number;
  /** New objects in a known folder. */
  fresh: number;
}

function iliasLine({ moduleCode, coursePage, text, fresh }: IliasChangeCount): string {
  const total = coursePage + text + fresh;
  const what =
    total === 1
      ? coursePage
        ? "Kursseite geändert"
        : text
          ? "Text geändert"
          : "neuer Eintrag"
      : coursePage
        ? `Kursseite und ${count(total - 1, "weitere Änderung", "weitere Änderungen")}`
        : text
          ? count(total, "Änderung", "Änderungen")
          : count(total, "neuer Eintrag", "neue Einträge");
  return moduleCode ? `${moduleCode}: ${what}` : what;
}

/** After a refresh: what changed in ILIAS besides files, in one notification, a line per module ("S100: Kursseite geändert"). */
export function iliasChangesText(modules: readonly IliasChangeCount[]): NotificationText {
  const total = modules.reduce((sum, m) => sum + m.coursePage + m.text + m.fresh, 0);
  return { title: `${plural(total, "Änderung", "Änderungen")} in ILIAS`, body: lines(modules.map(iliasLine)) };
}

/**
 * "Abgabe 4 in B110: jetzt am Di 24.11., 12:00", "Klausur B180 Jahresabschluss: Raum steht fest". Never the room itself. `alone`:
 * the only line, under a title that names its kind ("Anmeldung verschoben").
 */
export function dateChangeLine({ item, before, what, firstRoom }: DateChange, today: IsoDate, alone = false): string {
  const label = eventLabel(item.event);
  if (what === "room") return `${label}: ${firstRoom ? "Raum steht fest" : "Raum geändert"}`;
  const period = item.from !== undefined && item.until !== undefined && item.until > item.from;
  // Only the opening moved: the new opening is the news ("Anmeldung jetzt ab Mo 07.12.").
  const opening =
    item.from !== undefined &&
    item.from !== before.from &&
    item.until === before.until &&
    item.minute === before.minute;
  // Lines under "Termine geändert" say "Anmeldung" of a window, unless the window's own title does.
  const now = item.kind === "registration" && !alone && !namesRegistration(label) ? "Anmeldung jetzt" : "jetzt";
  if (opening || item.until === undefined) {
    const from = item.from === undefined ? "" : dayFrom(item.from, today);
    return `${label}: ${now} ab ${from}`;
  }
  const words = dayFrom(item.until, today);
  if (item.kind === "registration" || period) return `${label}: ${now} bis ${words}${at(item.minute)}`;
  return `${label}: ${now} ${onDay([item.until], today)}${due(item.minute)}`;
}

/** After a refresh: the mandatory dates it moved, in one notification. */
export function dateChangesText(changes: readonly DateChange[], today: IsoDate): NotificationText {
  const [only] = changes;
  let title = "Termine geändert";
  if (only && changes.length === 1) {
    const { item, what } = only;
    title =
      item.kind === "exam"
        ? what === "room"
          ? only.firstRoom
            ? "Prüfungsraum steht fest"
            : "Prüfungsraum geändert"
          : "Prüfung verschoben"
        : item.kind === "registration"
          ? "Anmeldung verschoben"
          : item.event.source === "ilias" && !isPeerFeedback(item.event)
            ? "Abgabe verschoben"
            : item.event.lookUp
              ? "Erinnerung verschoben"
              : "Frist verschoben";
  }
  return { title, body: lines(changes.map((change) => dateChangeLine(change, today, changes.length === 1))) };
}
