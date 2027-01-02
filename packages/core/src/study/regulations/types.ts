/**
 * The rules a student has to meet by a date, as the regulations set them: around each exam (the general part of the
 * Prüfungsordnung: withdrawal, illness, retakes, inspection) and once in the study (track choice, thesis, a semester abroad,
 * the last study semester, the grade, Zusatzleistungen). Every rule names where it stands; one that only the examinations
 * office, a leaflet or the model plan says, or that couldn't be checked against the ordinance, says so, so the app never passes
 * it off as the ordinance's. Numbers and enums; `wording` is a short German summary in the ordinance's terms where no shape fits
 * (thesis admission, the Gesamtnote), as a catalog keeps a module's assessment.
 */
import type { IsoDate } from "../../time/isoDate";
import type { ModuleCode } from "../../moduleCode";
import type { SemesterName } from "../semester/semesterName";

/**
 * `ordinance`: the Prüfungsordnung (general or special part). `office`: the examinations office's FAQ or a leaflet of the
 * department. `modelPlan`: the Studienverlaufsplan. `handbook`: the Modulhandbuch. `website`: a page of the department.
 */
export type SourceKind = "ordinance" | "office" | "modelPlan" | "handbook" | "website";

export interface RuleSource {
  /** The document as students cite it ("BRPO 2021", "BT EcoBA 2023", "FAQ Prüfungsamt"). */
  doc: string;
  /** Where in it ("§ 22 Abs. 1"). */
  ref?: string;
  /** The page of the official publication, or of the document where it has no other ("S. 12"). */
  page?: string;
  kind: SourceKind;
  url?: string;
}

export interface Sourced {
  sources: readonly RuleSource[];
  /** The value couldn't be checked against its source (a scanned page, a contradiction); the app marks it. */
  unconfirmed?: true;
}

/** How a general part counts working days and which ones a withdrawal needs. */
export interface WithdrawalRule extends Sourced {
  /** Withdrawal without a reason up to this many working days before a written exam (BRPO 2021: 1), null where `wording` says it. */
  writtenWorkingDays: number | null;
  /** The same for an oral exam (BRPO 2021: 6), null where the ordinance has no own rule. */
  oralWorkingDays: number | null;
  saturdayCounts: boolean;
  /** The rule in words where it holds for some exams only, so no exam gets a date from it. */
  wording?: string;
  /** Only the oral exams' day is in doubt: an office's page names another than the ordinance (`unconfirmed`: both days are). */
  oralUnconfirmed?: true;
}

/** Withdrawing for a good reason (illness): "unverzüglich", with a medical certificate, as the ordinance says. */
export interface IllnessRule extends Sourced {
  /**
   * When the certificate must be in after the exam, where a source gives a number, never the ordinance: working days
   * (Wirtschaftswissenschaft's Studienfachberatung, Informatik's Anmeldemodalitäten, Biologie's FAQ Studium allgemein: 3) or
   * calendar days (Psychologie's Klausuren page, "bis zum 3. Tag nach der verpassten Prüfung"). Its own source, so it never reads
   * as the ordinance's.
   */
  certificate: (Sourced & ({ workingDays: number } | { calendarDays: number })) | null;
  /** Without such a number: the rule in words where the ordinance says more on the certificate. */
  wording?: string;
}

/**
 * Why one number of retakes doesn't hold for each module of an Orientierungsprüfung; the app says it in words. `twoOfThree`: two of
 * the three modules make it up, and the ordinance doesn't say which. `oneExamOfModule`: only `exam`, one of the module's two, has the
 * one retake. `notStated`: no paragraph says how often, since the amendment of that year. `intermediateToo`: all its modules make up
 * the Zwischenprüfung as well, whose exams have one retake too but a later semester; `fixed` is the one that always counts for both.
 */
export type OpenRetake =
  | { kind: "twoOfThree" }
  | { kind: "oneExamOfModule"; exam: string }
  | { kind: "notStated"; since: number }
  | { kind: "intermediateToo"; fixed?: string };

export interface RetakeRule extends Sourced {
  /** Null where the exams differ (a Staatsexamen's Zwischenprüfung and its Übungen): `wording` says each, and no exam counts as used up. */
  maxAttempts: number | null;
  /**
   * Per retake (the 2nd attempt first): the latest semester it may fall in, counted in semesters after the failed exam
   * ("spätestens im zweiten Semester nach der betreffenden Prüfung"). Missing it fails the exam. Whether the second counts from
   * the first attempt or the first retake most general parts don't say, so the app dates only the first.
   */
  withinSemesters: readonly number[];
  /**
   * Each retake counts from the failed attempt before it, as some older general parts say ("nach dem vorangegangenen
   * erfolglosen Prüfungsversuch"); absent where the deadlines count from the first failure or the text doesn't say.
   */
  fromPrevious?: true;
  /**
   * The deadlines in the ordinance's words where semester counts can't hold them (a time in months, or two cases the app can't
   * tell apart); `withinSemesters` is then empty, so no retake gets a date.
   */
  wording?: string;
  /** Only for the exams of an Orientierungsprüfung: why one number of retakes doesn't hold for each of its modules. */
  open?: OpenRetake;
  /** A retake in the first weeks of the next semester counts for the one before, for the Orientierungsprüfung and the final deadline (BRPO § 26 Abs. 6: 4). */
  graceWeeks: number | null;
  passedRepeatable: boolean;
}

export interface InspectionRule extends Sourced {
  /** "In der Regel innerhalb von vier Wochen": the inspection follows the result within this many weeks. */
  withinWeeks: number | null;
}

/** The exam rules of one general part (BRPO 2021, MRPO 2021, the Lehramt's). */
export interface ExamProcedure {
  id: string;
  /** As students cite it ("BRPO 2021"). */
  name: string;
  withdrawal: WithdrawalRule;
  illness: IllnessRule;
  /** No-show without withdrawal, cheating: graded 5.0 (0 Punkte on the points scale), or what `wording` says. */
  noShow: Sourced & { wording?: string };
  retake: RetakeRule;
  /** The pass limit: up to a German grade (`passedUpTo`), or from a number of Punkte (`passedFrom`, `GradeScale` `points`). */
  passing: Sourced &
    ({ passedUpTo: number } | { passedFrom: number }) & { averageDecimals: number; averageCut: boolean };
  inspection: InspectionRule;
  reconsideration: Sourced | null;
  /**
   * Nachteilsausgleich: apply this many weeks before the exam, null where the ordinance sets no time. Where some exams differ,
   * `weeksBeforeOf` has their weeks by module and `wording` says it.
   */
  disadvantage:
    | (Sourced & { weeksBefore: number | null; weeksBeforeOf?: Readonly<Record<ModuleCode, number>>; wording?: string })
    | null;
}

/** When something happens in a study semester: by its start, in months of it ("Juni/Juli des 4. FS"), or by a day ("31.01."). */
export interface StudyWhen {
  studySemester: number;
  /** Calendar months (1–12) the step falls in; absent: by the semester's start. */
  months?: readonly number[];
  /** With one month: the last day of the step in it. */
  day?: number;
}

/**
 * Which Prüfungsordnung a catalog is: as students cite it ("PO 2023"), the first study start it applies to, and the last day
 * anyone studies under it, after which its students continue under the next one (the transition deadline); null where no
 * source sets it.
 */
export interface PoValidity extends Sourced {
  name: string;
  from: SemesterName | null;
  until: IsoDate | null;
}

/** A part's own extension or exception on a composed degree's shared `allExamsBy` deadline. */
export interface PartAllExamsBy extends Sourced {
  /** The part's catalog id. */
  part: string;
  wording: string;
}

/** One part's cap on Zusatzleistungen in a composed degree whose parts carry their own limits. */
export interface PartAdditional {
  /** The part's catalog id. */
  part: string;
  maxEcts: number | null;
}

/**
 * The exams of the Orientierungsprüfung where the ordinance gives them another retake rule than the programme's other exams, or
 * leaves open which it gives them: `open` then says so in place of the number of attempts, and `maxAttempts` is the most a student
 * may have.
 */
export interface OrientationRetake extends RetakeRule {
  modules: readonly ModuleCode[];
}

/**
 * Modules of other programmes whose ordinance, by the student's own one, rules withdrawal, illness, no-show and cheating ("gelten
 * … die Bestimmungen des Studienganges, aus dem die Prüfung stammt"). Everything else, the retakes too, stays the programme's.
 */
export interface ImportedExams extends Sourced {
  modules: readonly ModuleCode[];
  /** The general part of the programme they come from (`ExamProcedure.id`). */
  procedure: string;
}

/** The rules of one programme over the whole study, next to its catalog (same id). */
export interface StudyRules {
  catalogId: string;
  po: PoValidity;
  /** The general part whose exam rules apply. */
  procedure: string;
  /** Exams the general part's rules don't hold for (`moduleProcedureOf` applies both); absent where there are none. */
  orientationRetake?: OrientationRetake;
  importedExams?: ImportedExams;
  /**
   * All exams by the end of this study semester (the catalog's `maxStudySemesters`); `wording` for an extension that applies to
   * the whole degree, `byPart` where tied parts in a composed degree differ on their exception.
   */
  allExamsBy: (Sourced & { studySemester: number; wording?: string; byPart?: readonly PartAllExamsBy[] }) | null;
  /**
   * Choosing the track, where it falls inside the study: EcoBA by the start of the 3rd study semester (only the model plan says
   * so), International Economics' Double Degree by 31 January of the 1st. Null where it happens before the study starts.
   */
  trackChoice: (Sourced & StudyWhen & { wording?: string }) | null;
  thesis: {
    admission: (Sourced & { wording: string; ects: number | null }) | null;
    /** The topic round: when the student states preferences (B.Sc.: June/July of the 4th study semester). */
    allocation: (Sourced & StudyWhen & { wording: string }) | null;
  } | null;
  /** Applying for a semester abroad: when and through what (Erasmus in November of the 3rd study semester). */
  abroadApplication: (Sourced & StudyWhen & { wording: string }) | null;
  /** How the Gesamtnote is formed; `cut` null where the ordinance doesn't say whether it is cut or rounded. */
  /**
   * `inDegree`: what a part's own ordinance says of the Gesamtnote of a degree it is part of, where its Fachnote is on another
   * scale (AT Nebenfach Rechtswissenschaft § 23 (1) S. 2 leaves it to the Hauptfach's ordinance): the sources of why such a
   * degree has no Gesamtnote (`OverallGrade.mixedScales`).
   */
  grade: Sourced & { wording: string; decimals: number; cut: true | null; inDegree?: Sourced };
  /**
   * Zusatzleistungen beyond the degree (the catalog's `additionalMaxEcts`): `maxEcts` null where the ordinance allows them without
   * a limit; `byPart` in a composed degree whose parts carry their own limits; the rule null where no source says.
   */
  additional: (Sourced & { maxEcts: number | null; wording?: string; byPart?: readonly PartAdditional[] }) | null;
  /** Rules of this programme no field above holds, in the order they matter in the study (the parts of a Staatsexamen, its admission). */
  further?: readonly (Sourced & { title: string; wording: string })[];
}
