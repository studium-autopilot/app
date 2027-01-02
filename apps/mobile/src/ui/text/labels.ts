/**
 * German words for the enums core and the data layer return (the word list in scripts/oxlint-vocabulary.mjs). Pure; screens look
 * words up here instead of spelling them inline.
 */
import {
  chosenTrack,
  daysBetween,
  moduleShortName,
  orientationKind,
  trackRules,
  type IsoDate,
  type CourseKind,
  type EctsSummary,
  type EventCategory,
  type MilestoneKind,
  type ModuleStatus,
  type OrientationKind,
  type OrientationStatus,
  type PlanStatusKind,
  type ProgrammeCatalog,
  type StudyEvent,
  type TrackChoice,
} from "@studium-autopilot/core";
import type { EventKind } from "../tokens/theme";
import { TONE_TEXT, type Tone } from "../tokens/tone";
import { decimal, joinParts } from "./format";

export { TONE_TEXT, type Tone };

/** How far ahead a date may be and still be amber: a deadline or an open window that ends within a week. */
export const SOON_DAYS = 7;

/** Amber only for what ends soon; later dates stay muted, so the colour keeps meaning something. */
export function endsSoon(day: IsoDate, today: IsoDate): boolean {
  return daysBetween(today, day) <= SOON_DAYS;
}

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
 * Orientierungsprüfung, are never called one: "Fristmodule", the modules due by a study semester. `due` and `last` go before the
 * two days of a rule with an earlier semester: an Orientierungsprüfung "soll" be passed by it, a Zwischenprüfung "muss", and only
 * its repeat has longer.
 */
export const ORIENTATION_LABEL: Readonly<
  Record<OrientationKind, { name: string; short: string; done: string; due: string; last: string }>
> = {
  orientationExam: {
    name: "Orientierungsprüfung",
    short: "OP",
    done: "bestanden",
    due: "vorgesehen",
    last: "spätestens",
  },
  moduleDeadline: { name: "Fristmodule", short: "Frist", done: "erfüllt", due: "vorgesehen", last: "spätestens" },
  intermediateExam: {
    name: "Zwischenprüfung",
    short: "ZP",
    done: "bestanden",
    due: "abzulegen",
    last: "Wiederholung spätestens",
  },
  firstProof: {
    name: "Erster Leistungsnachweis",
    short: "1. LN",
    done: "erbracht",
    due: "vorgesehen",
    last: "spätestens",
  },
};

/** An Orientierungsprüfung's state in a short line, as a Heute tile has room for: "OP 12 / 24", "OP bestanden", "Frist erfüllt". */
export function orientationLine(status: Pick<OrientationStatus, "kind" | "met" | "ects" | "required">): string {
  const label = ORIENTATION_LABEL[status.kind];
  return status.met
    ? `${label.short} ${label.done}`
    : `${label.short} ${decimal(status.ects)} / ${decimal(status.required)}`;
}

/** What the regular semesters are called: with the practical training after them they are more than the Regelstudienzeit (Pharmazie). */
export const studyTimeName = ({
  trainingSemesters,
}: Pick<ReturnType<typeof trackRules>, "trainingSemesters">): string =>
  trainingSemesters ? "Ausbildungszeit" : "Regelstudienzeit";

type NamedMilestone = "degree" | "thesis" | "thesisAllocation" | "stateExamApplication" | "stateExamLatest";

const MILESTONE_LABEL: Readonly<Record<Exclude<MilestoneKind, NamedMilestone>, string>> = {
  chooseTrack: "Variante wählen",
  orientation: "Orientierungsprüfung",
  furtherDeadline: "Weitere Frist",
  abroadApplication: "Bewerbung fürs Auslandssemester",
  studyAbroad: "Auslandssemester",
  allExams: "Frist für alle Prüfungen",
};

/**
 * The Studienverlauf's milestones; the thesis under the name of its block in the regulations (EcoBA: "Bachelorarbeit"), its
 * topic choice with it ("Bachelorarbeit: Themenwahl"); a further exam with a deadline (`index`) under its own name, and a
 * Staatsexamen's state exam (`index`) under its short one ("Antrag M1", "Frist Z1").
 */
export function milestoneLabel(catalog: ProgrammeCatalog, track: TrackChoice, kind: MilestoneKind, index = 0): string {
  const rules = trackRules(catalog, track);
  const orientation =
    kind === "orientation"
      ? rules.orientation
      : kind === "furtherDeadline"
        ? rules.furtherDeadlines?.[index]
        : undefined;
  if (orientation) return ORIENTATION_LABEL[orientationKind(orientation)].name;
  if (kind === "stateExamApplication" || kind === "stateExamLatest") {
    const exam = rules.stateExams?.[index]?.module;
    const word = kind === "stateExamApplication" ? "Antrag" : "Frist";
    return exam === undefined ? word : `${word} ${moduleShortName(catalog, exam)}`;
  }
  if (kind === "degree") return `Ende der ${studyTimeName(rules)}`;
  if (kind !== "thesis" && kind !== "thesisAllocation") return MILESTONE_LABEL[kind];
  const { blocks, thesis } = rules;
  const name =
    blocks.find(({ pool }) => pool.kind === "modules" && thesis !== undefined && pool.codes.includes(thesis))?.name ??
    "Abschlussarbeit";
  return kind === "thesis" ? name : `${name}: Themenwahl`;
}

/** Heute's line under the progress: the Orientierungsprüfung, then each further exam with a deadline ("OP bestanden · ZP 1 / 3"). */
export function deadlinesLine({
  orientation,
  furtherDeadlines = [],
}: Pick<EctsSummary, "orientation" | "furtherDeadlines">): string | undefined {
  return (
    joinParts(...(orientation ? [orientation, ...furtherDeadlines] : furtherDeadlines).map(orientationLine)) ||
    undefined
  );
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

type KindFacts = Pick<StudyEvent, "category" | "interimTest" | "start"> &
  Partial<Pick<StudyEvent, "end" | "moduleCode">>;

/**
 * Calendar colour group of an event; deadlines draw in `warn`, interim tests with teaching, as in Prüfungen. An exam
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
