/** The student's own settings that the study rules depend on. */
import type { TrackChoice } from "./rules/types";
import type { SemesterName } from "./semester/semesterName";

export interface StudyProfile {
  /** A programme id from the registry; absent for EcoBA (`programmeOf` resolves it). In a degree made of parts, its first part. */
  programme?: string;
  /**
   * Every part of a degree made of parts (Hauptfach and Nebenfach, two Lehramt subjects and the Bildungswissenschaften), the first
   * repeating `programme`; it counts only while it does (`degreeOf`), so an older app that writes another programme without it
   * leaves that programme alone. Absent: a single programme. Written with `programme` and `track`, always.
   */
  parts?: readonly string[];
  /** First semester; null until entered, then the semester of today counts as the first (and results say so). */
  studyStart: SemesterName | null;
  track: TrackChoice;
  /** Urlaubssemester: enrolled but on leave; they don't count as study semesters. */
  leaveSemesters: readonly SemesterName[];
  /** Zielnote, 1.0–4.0; shown next to the grade, used by no rule. */
  targetGrade?: number;
  /** The first name the student typed, for Heute's greeting ("Guten Abend, Philip"); syncs with the profile (docs/sync.md). */
  firstName?: string;
}
