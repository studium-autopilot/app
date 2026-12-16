/**
 * German words for the enums core and the data layer return (docs/design.md word list, docs/glossary.md). Pure; screens look
 * words up here instead of spelling them inline.
 */
import {
  chosenTrack, daysBetween, orientationKind, trackRules, type IsoDate, type CourseKind, type EventCategory, type MilestoneKind, type ModuleStatus, type OrientationKind,
  type OrientationStatus, type PlanStatusKind, type ProgrammeCatalog, type StudyEvent, type TrackChoice,
} from "@studium-autopilot/core";
import { insideDesktopApp } from "../native/desktopPlatform";
import type { ClosedServices, LoginState, RefreshProblem } from "../state/connections";
import { VPN_SHORT_TEXT } from "./eduVpn";
import { count, joinParts, progressText } from "./format";
import type { FileCount } from "./syncNote";
import type { TextTone } from "./Text";
import type { EventKind } from "./theme";

/** How far ahead a date may be and still be amber: a deadline or an open window that ends within a week. */
export const SOON_DAYS = 7;

/** Amber only for what ends soon; later dates stay muted, so the colour keeps meaning something. */
export function endsSoon(day: IsoDate, today: IsoDate): boolean {
  return daysBetween(today, day) <= SOON_DAYS;
}

export type Tone = "good" | "warn" | "bad" | "info" | "accent" | "neutral";

/** A state's colour as text: a phone's compact rows write states as coloured words in the meta line instead of pills. */
export const TONE_TEXT: Readonly<Record<Tone, TextTone>> = { good: "good", warn: "warn", bad: "bad", info: "info", accent: "accentText", neutral: "muted" };

export const MODULE_STATUS_LABEL: Readonly<Record<ModuleStatus, string>> = {
  open: "offen",
  planned: "geplant",
  registered: "angemeldet",
  running: "läuft",
  passed: "bestanden",
  failed: "nicht bestanden",
  recognised: "anerkannt",
};

export const MODULE_STATUS_TONE: Readonly<Record<ModuleStatus, Tone>> = {
  open: "neutral",
  planned: "neutral",
  registered: "good",
  running: "accent",
  passed: "good",
  failed: "bad",
  recognised: "good",
};

export const COURSE_KIND_LABEL: Readonly<Record<CourseKind, string>> = {
  lecture: "Vorlesung",
  exercise: "Übung",
  tutorial: "Tutorium",
  seminar: "Seminar",
  other: "Lehrveranstaltung",
};

/** "Nach Teil": modules no block of the regulations takes (the maths preparatory course). */
export const OUTSIDE_BLOCKS = "Weitere";

/**
 * An Orientierungsprüfung rule by what it is (`OrientationKind`): its name; `short` where room is short (a module row, a model
 * plan cell, a Heute tile: "OP 12 / 24"); `done` once met. Module deadlines a Besonderer Teil sets under KRPO 2021, which has no
 * Orientierungsprüfung, are never called one: "Fristmodule", the modules due by a study semester.
 */
export const ORIENTATION_LABEL: Readonly<Record<OrientationKind, { name: string; short: string; done: string }>> = {
  orientationExam: { name: "Orientierungsprüfung", short: "OP", done: "bestanden" },
  moduleDeadline: { name: "Fristmodule", short: "Frist", done: "erfüllt" },
};

/** An Orientierungsprüfung's state in a short line, as a Heute tile has room for: "OP 12 / 24", "OP bestanden", "Frist erfüllt". */
export function orientationLine(status: Pick<OrientationStatus, "kind" | "met" | "ects" | "required">): string {
  const label = ORIENTATION_LABEL[status.kind];
  return status.met ? `${label.short} ${label.done}` : `${label.short} ${status.ects} / ${status.required}`;
}

const MILESTONE_LABEL: Readonly<Record<Exclude<MilestoneKind, "thesis" | "thesisAllocation">, string>> = {
  chooseTrack: "Variante wählen",
  orientation: "Orientierungsprüfung",
  abroadApplication: "Bewerbung fürs Auslandssemester",
  studyAbroad: "Auslandssemester",
  degree: "Ende der Regelstudienzeit",
  allExams: "Frist für alle Prüfungen",
};

/**
 * The Studienverlauf's milestones; the thesis under the name of its block in the regulations (EcoBA: "Bachelorarbeit"), its
 * topic choice with it ("Bachelorarbeit: Themenwahl").
 */
export function milestoneLabel(catalog: ProgrammeCatalog, track: TrackChoice, kind: MilestoneKind): string {
  const orientation = kind === "orientation" ? trackRules(catalog, track).orientation : undefined;
  if (orientation) return ORIENTATION_LABEL[orientationKind(orientation)].name;
  if (kind !== "thesis" && kind !== "thesisAllocation") return MILESTONE_LABEL[kind];
  const { blocks, thesis } = trackRules(catalog, track);
  const name = blocks.find(({ pool }) => pool.kind === "modules" && thesis !== undefined && pool.codes.includes(thesis))?.name ?? "Abschlussarbeit";
  return kind === "thesis" ? name : `${name}: Themenwahl`;
}

export const TRACK_OPEN = "noch offen";

/** The Variante as the regulations name it (the catalog's `tracks`), or "noch offen". */
export function trackLabel(catalog: ProgrammeCatalog, track: TrackChoice): string {
  const chosen = chosenTrack(catalog, track);
  return catalog.tracks.find((t) => t.id === chosen)?.name ?? TRACK_OPEN;
}

export const CATEGORY_LABEL: Readonly<Record<EventCategory, string>> = {
  semester: "Semester",
  lectureFree: "vorlesungsfrei",
  exam: "Prüfung",
  deadline: "Frist",
  introduction: "Einführung",
  teaching: "Lehre",
  studentCouncil: "Fachschaft",
  event: "Veranstaltung",
  ilias: "Aus ILIAS",
};

/**
 * A stretch of the semester rather than a date in it: an exam period ("Klausurphase Haupttermin WS 2026/27") or a lecture-free
 * entry ("Weihnachtspause", "Christi Himmelfahrt"). Termine draws them under the days, not among the dates (Philip, 22.11.:
 * "Klausuren und Semesterferien eindeutig"): drawn as a date, the period's red bar was an exam's chip and its days an exam's
 * dots, and a break a teaching bar.
 */
export type PhaseKind = "examPeriod" | "lectureFree";

export function isPhaseKind(kind: DateKind): kind is PhaseKind {
  return kind === "examPeriod" || kind === "lectureFree";
}

/** What an event is in a list or the month: one of the chips' four kinds, or a phase. */
export type DateKind = EventKind | "deadline" | PhaseKind;

type KindFacts = Pick<StudyEvent, "category" | "interimTest" | "start"> & Partial<Pick<StudyEvent, "end" | "moduleCode">>;

/**
 * Calendar colour group of an event; deadlines draw in `warn`, interim tests with teaching (design.md), as in Prüfungen. An exam
 * entry over several days that belongs to no module is the exam period, which core's exams leave out too (`allExams`); a
 * module's exam over several days stays an exam.
 */
export function eventKindOf({ category, interimTest, start, end, moduleCode }: KindFacts): DateKind {
  if (category === "lectureFree") return "lectureFree";
  if (category === "exam") {
    if (interimTest) return "uni";
    return moduleCode === undefined && end !== undefined && end > start ? "examPeriod" : "exam";
  }
  if (category === "deadline") return "deadline";
  if (category === "event" || category === "studentCouncil") return "event";
  return "uni";
}

export const EVENT_KIND_LABEL: Readonly<Record<DateKind, string>> = {
  exam: "Prüfung",
  deadline: "Frist",
  uni: "Uni",
  event: "Veranstaltung",
  examPeriod: "Prüfungsphase",
  lectureFree: "vorlesungsfrei",
};

export const PLAN_STATUS_LABEL: Readonly<Record<PlanStatusKind, string>> = {
  examPast: "Prüfung vorbei",
  preparation: "Prüfungsvorbereitung",
  done: "fertig",
  behind: "hinterher",
  preLearn: "vorlernen",
  waiting: "wartet auf Folien",
  ahead: "voraus",
  onTrack: "im Plan",
};

export const PLAN_STATUS_TONE: Readonly<Record<PlanStatusKind, Tone>> = {
  examPast: "neutral",
  preparation: "neutral",
  done: "good",
  behind: "warn",
  preLearn: "accent",
  waiting: "neutral",
  ahead: "good",
  onTrack: "good",
};

/** One word for the Uni-Login row in Einstellungen. */
export const LOGIN_STATE_WORD: Readonly<Record<LoginState, string>> = {
  none: "Eintragen",
  checking: "Prüfe …",
  verified: "Verbunden",
  rejected: "Fehler",
  paused: "Pause",
  interactive: "Fehler",
};

/** One sentence per refresh problem, never a raw error; `refreshProblemText` names the closed services for "vpn-required". */
const REFRESH_PROBLEM_TEXT: Readonly<Record<RefreshProblem, string>> = {
  offline: "Keine Verbindung zum Internet.",
  // The page's `VpnNotice` says what to do; the short form is for the refresh line and the refresh log.
  "vpn-required": VPN_SHORT_TEXT.both,
  "ilias-changed": "ILIAS sieht anders aus, wir kümmern uns.",
  "alma-changed": "Alma sieht anders aus, wir kümmern uns.",
  "login-rejected": "Uni-Login abgelehnt",
  "login-paused": "Uni-Login pausiert für 24 Stunden.",
  "login-interactive": "Die Uni verlangt eine Bestätigung im Browser.",
  "rate-limited": "Die Uni bremst gerade, später noch einmal.",
  server: "Die Uni antwortet gerade nicht.",
  "storage-full": "Der Speicher ist voll.",
};

/**
 * After a consent page, in the Windows app: its main process can't tell a tap from a background refresh, so the stored login waits
 * until the student enters the password again (docs/desktop.md › Login rules). On the phone a tap after confirming is enough.
 */
const DESKTOP_CONSENT_TEXT = "Im Browser bei ILIAS bestätigen, dann Passwort neu eingeben";

/** The Uni-Login row's line while the university wants a consent in the browser. */
export const consentDetailText = (): string => (insideDesktopApp() ? DESKTOP_CONSENT_TEXT : "Einmal im Browser bei ILIAS bestätigen");

/**
 * A refresh problem's sentence; a closed university network names the services the refresh found closed. `interactive`: what
 * the university wants in the browser, while the login waits for it (a second factor isn't supported yet). In the Windows app a
 * login held back after a consent page (refused, or tried and refused by the main process) has one remedy, which it names.
 */
export function refreshProblemText(problem: RefreshProblem, closed: ClosedServices | null, interactive: "consent" | "mfa" | null = null): string {
  const heldForConsent = interactive === "consent" && (problem === "login-interactive" || problem === "login-paused");
  if (heldForConsent && insideDesktopApp()) return `${DESKTOP_CONSENT_TEXT}.`;
  if (problem === "login-interactive" && interactive === "mfa") return "Der zweite Faktor wird noch nicht unterstützt.";
  return problem === "vpn-required" && closed ? VPN_SHORT_TEXT[closed] : REFRESH_PROBLEM_TEXT[problem];
}

/**
 * What a running refresh is doing, in one sentence from start to end: the downloads once their total holds (`refreshFiles`), else
 * that it looks for what is new. Its steps (feeds, Belegungen, folders) are the app's business, not the student's.
 */
export function refreshRunningText(files: FileCount | null): string {
  return files ? progressText(files.done, files.total) : "Suche nach Neuem …";
}

/** A refresh that ended well, with the files it loaded: "Aktualisiert · 12 Unterlagen geladen". */
export function refreshDoneText(downloaded: number): string {
  return joinParts("Aktualisiert", downloaded > 0 ? `${count(downloaded, "Unterlage", "Unterlagen")} geladen` : null);
}

/** Import warnings (`parseCardText`, `parseTsv`), by code. */
export const IMPORT_WARNING_TEXT: Readonly<Record<string, string>> = {
  ignoredText: "Text ohne Karte",
  mergedLine: "an die Antwort darüber angehängt",
  separatorWithoutSpaces: "„::“ ohne Leerzeichen, als Text gelesen",
  emptySide: "Frage oder Antwort leer",
  duplicateId: "doppelte Kennung, ohne sie übernommen",
  unclosedFence: "Codeblock ohne Ende, Rest übersprungen",
  missingBack: "Antwort fehlt",
  mediaDropped: "Bild oder Ton weggelassen",
  emptyRow: "leere Zeile",
};

/**
 * ILIAS object types of the item rows, named as ILIAS names them; anything else is an "Eintrag". The label stands first in the
 * row's second line, so a forum or a test is recognisable without a symbol.
 */
const ITEM_TYPE_LABEL: Readonly<Record<string, string>> = {
  frm: "Forum",
  tst: "Test",
  webr: "Link",
  xvid: "Video",
  // A video from another site embedded on a course page, or a media pool's video; its row opens that site or ILIAS's preview.
  mob: "Video",
  // A media pool's content snippet; its row opens ILIAS's preview.
  pg: "Inhaltsschnipsel",
  exc: "Übung",
  grp: "Gruppe",
  mep: "Medienpool",
  lti: "Werkzeug",
  svy: "Umfrage",
  wiki: "Wiki",
  lm: "Lernmodul",
  htlm: "Lernmodul",
  sahs: "Lernmodul",
  glo: "Glossar",
  blog: "Blog",
  dcl: "Datensammlung",
  book: "Buchungspool",
  poll: "Abstimmung",
  chtr: "Chat",
};

export const itemTypeLabel = (type: string): string => ITEM_TYPE_LABEL[type] ?? "Eintrag";

/** The kinds a folder shows as one row each ("10 Gruppen", `folderLayout.ts`). */
const ITEM_TYPE_PLURAL: Readonly<Record<string, string>> = {
  grp: "Gruppen",
  frm: "Foren",
  mep: "Medienpools",
  lti: "Werkzeuge",
  svy: "Umfragen",
  wiki: "Wikis",
  blog: "Blogs",
  dcl: "Datensammlungen",
  book: "Buchungspools",
  poll: "Abstimmungen",
  chtr: "Chats",
};

export const itemTypePlural = (type: string): string => ITEM_TYPE_PLURAL[type] ?? "Einträge";

export const RATING_LABEL = ["Nochmal", "Schwer", "Gut", "Einfach"] as const;
