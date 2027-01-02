/**
 * Shared shapes for dated things: events (deadlines, exams, uni events) and timetable sessions. Producers (central data, ILIAS
 * calendar, Alma timetable, the student's own entries) all deliver these; the study rules and the app only read them.
 * Times are Europe/Berlin wall clock (minutes after midnight); see `core/time`.
 */
import type { ModuleCode } from "../moduleCode";
import type { IsoDate } from "../time/isoDate";

/** The categories of the central data contract (`kategorie`), plus the kinds ILIAS and the student add. */
export type EventCategory =
  | "semester"
  | "lectureFree"
  | "exam"
  | "deadline"
  | "introduction"
  | "teaching"
  | "studentCouncil"
  | "event"
  /** A date from the ILIAS calendar the app doesn't model further: course and group start and end, a session no timetable has. */
  | "ilias";

/** `alma`: an exam the student is registered for on Alma's page "Belegungen". */
export type EventSource = "central" | "ilias" | "own" | "alma";

/** Central data `thema`: what a student can hide as a whole. `required` (Pflicht) is never hidden. */
export type EventTopic =
  | "required"
  | "courses"
  | "career"
  | "scholarshipsAbroad"
  | "initiatives"
  | "leisure"
  | "engagement"
  | "studies"
  /** Not from the central data: the quiet ILIAS calendar dates (`iliasDateEvents`). */
  | "ilias";

export interface StudyEvent {
  /**
   * Opaque and stable per source, prefixed with the source: `central:<id>`, `ilias:<key>`, `own:<uuid>`,
   * `alma:<semester>/<title>/<day>`.
   */
  id: string;
  source: EventSource;
  title: string;
  category: EventCategory;
  start: IsoDate;
  startMinute?: number;
  /** Last day for multi-day events (inclusive). */
  end?: IsoDate;
  endMinute?: number;
  place?: string;
  info?: string;
  moduleCode?: ModuleCode;
  /** Central data `gruppe`: the organising group's id in `quellen.json`. Without one the event isn't tied to a group. */
  groupId?: string;
  /** Central data `thema`. Without one the event is never hidden by topic. */
  topic?: EventTopic;
  optional: boolean;
  /** The date is an estimate; the university hasn't published it yet. */
  estimated: boolean;
  /**
   * The date comes from the cohort's chat and no official source confirms it (central `inoffiziell`; it is `estimated` too). The
   * app shows it marked as such, never as a fact.
   */
  unofficial?: true;
  /**
   * A central deadline entry that asks the student to look something up on its day ("Prüfungstermine SS 2027 prüfen": the exam
   * plan is expected then), not a date anything closes on. It reminds as such, never as a deadline.
   */
  lookUp?: true;
  /** A resit exam (Nachholtermin). */
  resit: boolean;
  interimTest: boolean;
  registration?: {
    kind?: "exam" | "course";
    from?: IsoDate;
    fromMinute?: number;
    until?: IsoDate;
    untilMinute?: number;
    /** The student is registered already (an ILIAS group they are in): shown so, never rung. */
    registered?: boolean;
  };
  /**
   * The course a registration window belongs to (Alma's enrollment window of a central course, `courseRegistrationEvents`), with
   * its parallel group when the window is that group's own. The title is then the course's, which never goes on the lock screen.
   */
  course?: { semester: string; kind: CourseKind; group?: string };
  /**
   * The course in Alma a registration window enrolls in, with `moduleCode`: its semester and title, as one module can have two
   * courses (B321). Alma's windows of central courses and the central "Belegfrist <Code> <Titel>" dates carry it, so a tick on
   * one window of a course counts for all of them (`tickedWindows`).
   */
  enrollsIn?: { semester: string; title: string };
  /**
   * The date is for the module's parallel groups of this kind that meet on this ISO weekday (1 = Monday): central `fuer`, a sheet
   * due a day and a half before one's tutorial, one entry per weekday. `forMyGroups` keeps the student's own group's; while it
   * doesn't know their group it keeps every weekday's, marked `unsure` with the first day of the week of tutorials the date is
   * for (the same on every weekday's date of one sheet), and only the earliest of them reminds. No week where the sheet has two
   * dates for one weekday's groups: each of them stands alone then.
   */
  forGroups?: { kind: CourseKind; weekday: number; unsure?: { week?: IsoDate } };
  /** The Orientierungsprüfung deadline that applies only to students who started in this semester. */
  orientationCohort?: string;
  sourceUrl?: string;
  /** Where the date comes from when there is no public page ("Rundmail des Prüfungsamts vom 14.10.2026"). */
  sourceText?: string;
  checkedOn?: IsoDate;
  cancelled: boolean;
  /**
   * The central entries this event stands for, one per subject, where several of the student's subjects register for their exams
   * in one window: one date everywhere, and each entry keeps its id, text and source. The app builds it (`sharedWindows.ts`).
   */
  sharedBy?: readonly { subject: string; event: StudyEvent }[];
  /**
   * The student is registered for this exam on Alma's page "Belegungen": which entry says so (`entryKey`), the day of the read,
   * Alma's (first) day of the exam, the semester Alma books it for ("Semester der Leistung") and the form it names ("Mündliche Prüfung").
   * On an Alma exam, and on the date of another source that stands for the same exam.
   */
  alma?: { entry: string; on: IsoDate; day: IsoDate; semester?: string; form?: string };
  /** Alma lists this exam with another status, in its word ("nicht zugelassen"): not registered, whatever the student ticked. */
  almaStatus?: { entry: string; on: IsoDate; text: string };
}

/** The student's own state for any event, kept apart from the (replaceable) event row. */
export interface EventState {
  eventId: string;
  done: boolean;
  hidden: boolean;
  note?: string;
  updatedAt: number;
}

export type CourseKind = "lecture" | "exercise" | "tutorial" | "seminar" | "other";
export type SessionSource = "alma" | "central" | "own";

/** A window with both ends known to the minute, as Alma states its enrollment windows ("Belegfrist"). */
export interface RegistrationWindow {
  from: IsoDate;
  fromMinute: number;
  until: IsoDate;
  untilMinute: number;
}

/** A course in the timetable: one lecture, exercise group or tutorial of a module in one semester. */
export interface CourseSeries {
  id: string;
  source: SessionSource;
  moduleCode?: ModuleCode;
  kind: CourseKind;
  title: string;
  /** Group label, e.g. "Gruppe 3". */
  group?: string;
  semester: string;
  /** The student's group among the course's parallel ones: their group on ILIAS, or the one they chose (`withMyGroups`). */
  myGroup?: "ilias" | "choice";
  /** The course's page at its source (Alma's course details), when the source links one. */
  sourceUrl?: string;
  /** The source's own words on the course (Alma's "Übungsteil zur Vorlesung …"), when they say more than its kind. */
  note?: string;
  /** Alma's enrollment windows for this course or group (central `belegfristen`), past ones too, and the page that lists them. */
  enrollment?: { windows: readonly RegistrationWindow[]; url: string };
  /** Alma cancelled the whole course or group (central `abgesagt`): every session is cancelled, and the group stays on offer. */
  cancelled?: true;
  /** Alma's teaching language for the course (central `sprache`: "deutsch", "englisch"). */
  language?: string;
}

/** An unofficial word on one session: each field only where it differs from the official one. Real times, as the chat says them. */
export interface UnofficialHint {
  cancelled?: true;
  room?: string;
  startMinute?: number;
  endMinute?: number;
}

/** One concrete occurrence of a course series. Real times: c.t. is already applied. */
export interface Session {
  seriesId: string;
  date: IsoDate;
  startMinute: number;
  endMinute: number;
  room?: string;
  online: boolean;
  status: "normal" | "changed" | "cancelled" | "extra";
  /** For `changed`: the series' usual room and time, so the grid can say "HS 9 statt HS 1". */
  usual?: { room?: string; startMinute: number; endMinute: number };
  /** For `cancelled`: a break or free day is not an exception and shows neutral. */
  cancelledBy?: "break" | "source";
  /**
   * What the cohort's chat says differs this time and no official source confirms (central `inoffiziell`). The fields above stay
   * the official ones, so merging, changes and notifications never take a rumour for a fact; the screens show this marked.
   */
  unofficial?: UnofficialHint;
  /**
   * Alma's remark on the date row this session comes from (central `bemerkung`: "Übung", "Nachholklausur", "online"), the same on
   * every session of that row. Text only: it never changes the official fields, and a changed remark is no timetable change.
   */
  remark?: string;
  /**
   * The source's appointment the session belongs to (a hash of Alma's VEVENT UID: one per weekly rule or single date), so that
   * another group of a course with one title reads as another appointment, not as moved sessions (`timetableChanges`).
   */
  appointment?: string;
}
