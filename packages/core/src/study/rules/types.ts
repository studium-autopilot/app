/**
 * The catalog of one programme in the shape every Wirtschaftswissenschaft programme fits (Bachelor, Master, Nebenfach, Lehramt):
 * module facts, areas, and per track the blocks of the regulations with their ECTS ranges and pools, sums across blocks, the
 * grade formula, the Orientierungsprüfung and the model plan. Rules no shape covers stay notes (`gaps`, `unchecked`), never
 * guessed. User state (status, grades, the block or area a module counts in) never lives here.
 */
import type { ModuleCode } from "../../moduleCode";
import type { IsoDate } from "../../time/isoDate";
import type { RuleSource } from "../regulations/types";

/**
 * The university's faculties, by which the programme picker groups (`wiso`: Wirtschafts- und Sozialwissenschaftliche Fakultät;
 * `zith`: the Zentrum für Islamische Theologie, which belongs to none).
 */
export const FACULTIES = ["evtheol", "kaththeol", "jura", "med", "phil", "wiso", "mathnat", "zith"] as const;
export type Faculty = (typeof FACULTIES)[number];

/**
 * What a catalog's amounts (`ects`, `totalEcts`, a block's range) count. `proof`: the Leistungen a Staatsexamen asks for, each 1,
 * where the ordinance sets no credit points; their total is the catalog's own count, never the ordinance's.
 */
export const AMOUNT_UNITS = ["ects", "proof"] as const;
export type AmountUnit = (typeof AMOUNT_UNITS)[number];

/**
 * What a part of a degree made of parts is: `major` Hauptfach (with its
 * überfachliche berufsfeldorientierte Kompetenzen, as its Besonderer Teil counts them), `minor` Nebenfach, `subject` a Lehramt
 * subject, `education` the Bildungswissenschaften.
 */
export const PART_ROLES = ["major", "minor", "subject", "education"] as const;
export type PartRole = (typeof PART_ROLES)[number];

/** A catalog that is one part of a degree made of parts: its frame (the framework ordinance) and its place in it. */
export interface CatalogPart {
  frame: string;
  role: PartRole;
  /** The Fachgebiet: no two parts of a degree share one (KRPO § 3 (1) S. 2; two Lehramt subjects are two). */
  subject: string;
  /** The part as the app names it next to the others ("Soziologie", "Bildungswissenschaften"). */
  name: string;
  /** Fachgebiete this part never combines with (a Hauptfach's negative list, KRPO § 3 (1) S. 1); either side's list counts. */
  excludes?: readonly string[];
  sources: readonly RuleSource[];
}

/**
 * A grade scale. `grade`, where `kind` is absent: the German grades, lower is better, valid
 * `steps` (1,0, 1,3 … 5,0) up to the pass limit `passedUpTo`. `points`: the juristische Punkte, higher is better, a grade from 0 to
 * `max` with up to two decimals (a module of several exams is their CP-weighted mean), passed from `passedFrom`; `toGrade` is the
 * ordinance's table from Punkte to German grades, the first entry whose `from` a value reaches, highest `from` first: read only
 * for the Lernplan's share by target grade (`targetAsGrade`), never for a grade. `decimals`: those the scale's Gesamtnote (a part's Fachnote) keeps, cut.
 */
export type GradeScale =
  | { kind?: "grade"; steps: readonly number[]; passedUpTo: number; decimals: number }
  | {
      kind: "points";
      max: number;
      passedFrom: number;
      decimals: number;
      toGrade: readonly { from: number; grade: number }[];
    };

/**
 * The student's degree made of parts, on the catalog the app composes from them: the frame, the parts it has catalogs for in the
 * frame's order (the first is the profile's programme), and the frame's slots it has none for, once per slot. `scale`: a part
 * whose grades are on another scale than the degree's (a Nebenfach in Punkten), with the modules the degree counts in it.
 */
export interface Composition {
  frame: string;
  parts: readonly {
    id: string;
    role: PartRole;
    name: string;
    department: string | null;
    codePrefix?: string;
    /** Module codes this part owns (listed here first, where they count). */
    modules?: readonly ModuleCode[];
    scale?: { grades: GradeScale; modules: readonly ModuleCode[] };
  }[];
  missing: readonly PartRole[];
}

/**
 * One part of a composed Gesamtnote: its Fachnote from its own `groups` (indices into the grade's groups) by its own weighting,
 * cut to its own decimals, weighted with the others by `weight` (scaled to the parts that have grades, as groups are).
 * `part`: the index in `Composition.parts`, or `thesis` where the frame weighs the thesis on its own (Lehramt). `scale`: the
 * part's own where it isn't the degree's; the Fachnote is formed and cut on it, and the degree has no Gesamtnote
 * (`OverallGrade.mixedScales`).
 */
export interface GradePart {
  part: number | "thesis";
  groups: readonly number[];
  weight: number;
  weighting?: "share" | "factor";
  decimals: number;
  scale?: GradeScale;
}

/** A part's own rules inside a composed track, index-aligned with `Composition.parts`. */
export interface TrackPart {
  /** The part's own track. */
  track: TrackId;
  /** Its blocks as the composed track names them. */
  blocks: readonly BlockId[];
  totalEcts: number;
  orientation?: OrientationRule;
}

/** A variant of the programme with its own rules: an id from `ProgrammeCatalog.tracks` (EcoBA: `economics`, `ba`, `none`). */
export type TrackId = string;
/** The student's choice; `open` until chosen (EcoBA: before the 3rd study semester). `open` is never a track id. */
export type TrackChoice = TrackId | "open";
export type Term = "winter" | "summer";
export type BlockId = string;
export type AreaId = string;

export interface ModuleFacts {
  code: ModuleCode;
  title: string;
  titleEn: string;
  /** Short name for tight spaces (timetable cells). */
  short?: string;
  ects: number;
  graded: boolean;
  /** Areas the module can count in, the default first (the handbook's "Anrechnung in"). */
  areas: readonly AreaId[];
  /** The study semester the handbook suggests; placement falls back to it once the student chooses the module. */
  recommendedSemester: number;
  offered: readonly Term[];
  languages: readonly ("de" | "en")[];
  /** Form of assessment as the handbook words it (German). */
  assessment: string;
  /** False for courses outside the regulations (a preparatory course): never in a plan, ECTS or grade. */
  countsTowardDegree: boolean;
  /** Numbers and titles of its courses in Alma, where they have names of their own. */
  courses?: readonly string[];
}

/**
 * A course of a Schwerpunktbereich: a lecture of the catalog by its `code`, or by its `title` one that has no name of its own
 * there (a Seminar, whose theme changes). `duty`: compulsory, elective, or one of a few to choose from (`FocusArea.minChoice`).
 */
export interface FocusCourse {
  code?: ModuleCode;
  title?: string;
  duty: "compulsory" | "elective" | "choice";
  /** Semesterwochenstunden as the plan prints them ("2", "2–3", "3+2"). */
  sws: string;
  terms: readonly Term[];
  /** The plan promises it only "nach Angebot". */
  asOffered?: boolean;
  /** The first study semester the plan allows it in, where that is later than the Schwerpunkt's own. */
  fromStudySemester?: number;
  /** What the plan says about it besides (German). */
  note?: string;
}

export interface FocusArea {
  /** As the ordinance counts them: "1a", "2". */
  id: string;
  name: string;
  /** The written part of the exam: a Klausur, a Studienarbeit, or the student's choice. */
  written: "exam" | "paper" | "either";
  /** The last day the faculty hands out a Studienarbeit where the written part changed to a Klausur. */
  paperUntil?: IsoDate;
  /** How many of the `choice` courses a student needs. */
  minChoice?: number;
  page: string;
  courses: readonly FocusCourse[];
}

/**
 * Rechtswissenschaft's Schwerpunktstudium: one of the areas, chosen by the student and kept as the `countsIn` of `module`
 * (`focusArea`), with its courses, which carry no credit, and its exam.
 */
export interface FocusStudy {
  module: ModuleCode;
  exam: ModuleCode;
  /** The study semester from which the app shows the open choice. */
  fromStudySemester: number;
  minSws: number;
  areas: readonly FocusArea[];
}

export interface Area {
  id: AreaId;
  name: string;
  /** What area rules count, e.g. `economics` or `business` for "two VWL areas"; Data Science has both. */
  tags: readonly string[];
  /** Takes any module of the programme that counts toward the degree (Elective Studies). */
  anyModule?: boolean;
}

/** Where a block's ECTS come from. */
export type Pool =
  /** Every listed module is compulsory. */
  | { kind: "modules"; codes: readonly ModuleCode[] }
  /** Modules from the list up to the block's ECTS, or exactly `count` of them. */
  | { kind: "choose"; codes: readonly ModuleCode[]; count?: number }
  /**
   * `count` areas (EcoBA: exactly 3), each used one within `perArea` or its own entry in `ranges` (an unused area is fine,
   * which is how "0 or at least 6" reads), with at least `minByTag[tag]` areas carrying a tag and every `required` area used.
   */
  | {
      kind: "areas";
      count: { min: number; max: number };
      perArea: { min: number; max: number };
      ranges?: Readonly<Record<AreaId, { min: number; max: number }>>;
      minByTag?: Readonly<Record<string, number>>;
      required?: readonly AreaId[];
    }
  /**
   * Courses the student enters (SQ courses, languages, credits from abroad). With `module`, the module stands for the whole
   * block once it is done (SQ100), and the courses count only until then.
   */
  | { kind: "own"; module?: ModuleCode }
  /** Any module of the catalog that counts toward the degree and no `modules` pool of the track lists (a free elective). */
  | { kind: "any" };

export interface Block {
  id: BlockId;
  /** As the regulations name it ("Pflichtbereich", "Schwerpunktbereiche", "International Profile"). */
  name: string;
  ects: { min: number; max: number };
  pool: Pool;
  /**
   * In a degree made of parts, where the other subject settles the block: the blocks in its place beside those Fachgebiete,
   * without `subjects` beside any other. The first that fits holds (`besideSubject`).
   */
  beside?: readonly { subjects?: readonly string[]; blocks: readonly Block[] }[];
}

export type ModelPlanEntry =
  | { kind: "module"; studySemester: number; ects: number; code: ModuleCode }
  /** ECTS of a block in that semester; several blocks where the plan leaves the choice open ("Profilbildungsbereich BWL/VWL"). */
  | { kind: "block"; studySemester: number; ects: number; blocks: readonly BlockId[] };

/** A recommendation of the handbook the app shows in the Studienverlauf and doesn't check (a semester abroad). */
export interface TrackMilestone {
  kind: "studyAbroad";
  studySemester: number;
}

/**
 * What an `OrientationRule` is. `orientationExam`: the Orientierungsprüfung of a Prüfungsordnung. `moduleDeadline`: deadlines a
 * Besonderer Teil sets for single module exams without one (KRPO 2021 has no Orientierungsprüfung; its § 32 lets a part's BT
 * set such deadlines, and a missed one ends the Prüfungsanspruch in that part): the same arithmetic, never called an
 * Orientierungsprüfung, and never given the central department's Orientierungsprüfung dates. `intermediateExam`: a Staatsexamen's
 * Zwischenprüfung.
 */
export const ORIENTATION_KINDS = ["orientationExam", "moduleDeadline", "intermediateExam"] as const;
export type OrientationKind = (typeof ORIENTATION_KINDS)[number];

/**
 * The Orientierungsprüfung: `requiredEcts` from `modules` by the end of a study semester. `groups`, where the ordinance asks for
 * some from each of several lists ("INFM1110 oder INFM1120 und INFM1010 oder INFM1020"): each group's ECTS from its modules
 * too, so the total alone never reads as met. `kind`: `orientationExam` where absent. `dueStudySemester`: the earlier semester by
 * whose end the ordinance says it should be passed ("soll bis zum Ende des zweiten Semesters"), before the last one.
 * `repeatWithinSemesters`: a failed part counts only when repeated that many study semesters later ("einmal im darauffolgenden
 * Fachsemester"), which can bring the last day forward.
 */
export interface OrientationRule {
  kind?: OrientationKind;
  modules: readonly ModuleCode[];
  requiredEcts: number;
  deadlineStudySemester: number;
  dueStudySemester?: number;
  repeatWithinSemesters?: number;
  groups?: readonly { modules: readonly ModuleCode[]; requiredEcts: number }[];
}

export interface TrackRules {
  totalEcts: number;
  regularStudySemesters: number;
  /** All exams by the end of this study semester; null where the ordinance sets no such semester (some older general parts). */
  maxStudySemesters: number | null;
  /** Zusatzleistungen beyond the degree, outside the grade; null where the ordinance allows them without a limit. */
  additionalMaxEcts: number | null;
  blocks: readonly Block[];
  /** Sums across blocks, e.g. IE's Schwerpunkte plus International Profile = 87. */
  sums: readonly { blocks: readonly BlockId[]; min: number; max: number }[];
  /**
   * The Gesamtnote: ECTS-weighted means per group of blocks, weighted; a plain average is one group with weight 1. `weighting`
   * `factor`: each weight multiplies its group's graded ECTS in one ECTS-weighted mean instead of being the group's share
   * ("die Masterarbeit zählt doppelt", "Mathematik mit dem halben Gewicht"), which stays exact while grades are missing.
   */
  grade: {
    groups: readonly { blocks: readonly BlockId[]; weight: number }[];
    weighting?: "share" | "factor";
    parts?: readonly GradePart[];
  };
  /**
   * A composed degree's Orientierungsprüfung: every part's modules and ECTS, the earliest deadline (the safe side), one group per
   * part, so a reader of one rule never reads it as met early. Each part's own rule is in `parts`.
   */
  orientation?: OrientationRule;
  /** Exams due by a study semester after the Orientierungsprüfung, in the order they fall due (Rechtswissenschaft's Zwischenprüfung). */
  furtherDeadlines?: readonly OrientationRule[];
  /** A composed degree's parts in this track (`ProgrammeCatalog.composition`). */
  parts?: readonly TrackPart[];
  /** The thesis module; the Studienverlauf shows it in its planned semester, else in the last regular one. */
  thesis?: ModuleCode;
  modelPlan: readonly ModelPlanEntry[];
  milestones?: readonly TrackMilestone[];
}

export interface ProgrammeCatalog {
  id: string;
  programme: string;
  university: string;
  /**
   * The department that runs the programme (`wiwi` for the Fachbereich Wirtschaftswissenschaft); null only for a programme the
   * app has no catalog for. The central data's department dates, exam periods and contacts are `wiwi`'s (`inCentralDepartment`).
   */
  department: string | null;
  /** The faculty the department belongs to, which groups the programme picker; null with the department. */
  faculty: Faculty | null;
  /** What the amounts count; ECTS where absent (`unitOf`). */
  unit?: AmountUnit;
  /**
   * The prefix the catalog put before its handbook's codes because they are generic or another programme prints them too
   * (`MEW-` for `MA-01`, an older PO's `SOZ18-` for a `So-B1` the current PO prints for another module): a title naming the
   * printed code still finds the module (`catalogModuleInText`).
   */
  codePrefix?: string;
  /** The faculty prints no codes: a title names its module by the module's own name (`moduleNamedBy`). */
  coursesByTitle?: boolean;
  focus?: FocusStudy;
  /** Where the catalog is one part of a degree made of parts (a Hauptfach, a Lehramt subject); absent for a whole programme. */
  part?: CatalogPart;
  /** On the catalog the app composes from a degree's parts (`composedCatalog`); never in a catalog file. */
  composition?: Composition;
  sources: readonly { id: string; title: string; url: string }[];
  modules: readonly ModuleFacts[];
  areas: readonly Area[];
  /** `start`: the plan of those who begin in that term. Such tracks follow from the study start, so nobody chooses one (`profileInCatalog`). */
  tracks: readonly { id: TrackId; name: string; start?: Term }[];
  /** The track whose rules apply while the student hasn't chosen: the one that keeps every choice possible. */
  undecidedTrack: TrackId;
  /** With more than one track: the study semester by whose start the student chooses one (EcoBA: the 3rd). */
  trackChoiceStudySemester?: number;
  rules: Readonly<Record<TrackId, TrackRules>>;
  /** The general part's grade scale and the decimals the Gesamtnote keeps (cut, not rounded). */
  grades: GradeScale;
  /** What the sources leave open or contradict, with the reading the catalog uses; for maintainers, not shown in the app. */
  gaps: readonly { id: string; modules: readonly ModuleCode[]; note: string }[];
  /** Rules the shape can't express, with their source; kept so nothing gets lost, neither checked nor shown. */
  unchecked: readonly { note: string; source: string }[];
}
