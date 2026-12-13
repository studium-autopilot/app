/**
 * The catalog of one programme in the shape every Wirtschaftswissenschaft programme fits (Bachelor, Master, Nebenfach, Lehramt):
 * module facts, areas, and per track the blocks of the regulations with their ECTS ranges and pools, sums across blocks, the
 * grade formula, the Orientierungsprüfung and the model plan. Rules no shape covers stay notes (`gaps`, `unchecked`), never
 * guessed. User state (status, grades, the block or area a module counts in) never lives here.
 */
import type { ModuleCode } from "../../moduleCode";

/** The university's faculties, by which the programme picker groups (`wiso`: Wirtschafts- und Sozialwissenschaftliche Fakultät). */
export const FACULTIES = ["evtheol", "kaththeol", "jura", "med", "phil", "wiso", "mathnat"] as const;
export type Faculty = (typeof FACULTIES)[number];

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
 * The Orientierungsprüfung: `requiredEcts` from `modules` by the end of a study semester. `groups`, where the ordinance asks for
 * some from each of several lists ("INFM1110 oder INFM1120 und INFM1010 oder INFM1020"): each group's ECTS from its modules
 * too, so the total alone never reads as met.
 */
export interface OrientationRule {
  modules: readonly ModuleCode[];
  requiredEcts: number;
  deadlineStudySemester: number;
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
  grade: { groups: readonly { blocks: readonly BlockId[]; weight: number }[]; weighting?: "share" | "factor" };
  orientation?: OrientationRule;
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
  /**
   * The prefix the catalog put before its handbook's codes because they are generic or another programme prints them too
   * (`MEW-` for `MA-01`): a title naming the printed code still finds the module (`catalogModuleInText`).
   */
  codePrefix?: string;
  sources: readonly { id: string; title: string; url: string }[];
  modules: readonly ModuleFacts[];
  areas: readonly Area[];
  tracks: readonly { id: TrackId; name: string }[];
  /** The track whose rules apply while the student hasn't chosen: the one that keeps every choice possible. */
  undecidedTrack: TrackId;
  /** With more than one track: the study semester by whose start the student chooses one (EcoBA: the 3rd). */
  trackChoiceStudySemester?: number;
  rules: Readonly<Record<TrackId, TrackRules>>;
  /** The general part's grade scale: valid steps, the pass limit, the decimals the Gesamtnote keeps (cut, not rounded). */
  grades: { steps: readonly number[]; passedUpTo: number; decimals: number };
  /** What the sources leave open or contradict, with the reading the catalog uses; for maintainers, not shown in the app. */
  gaps: readonly { id: string; modules: readonly ModuleCode[]; note: string }[];
  /** Rules the shape can't express, with their source; kept so nothing gets lost, neither checked nor shown. */
  unchecked: readonly { note: string; source: string }[];
}
