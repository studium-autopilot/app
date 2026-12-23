import { ALMA_ORIGIN, ALMA_PATHS } from "@studium-autopilot/uni";

/**
 * Alma's start page: the app links no deeper to the exam registration (no documented deep link; research 05.12. § 5). It is under
 * "Mein Studium › Studienplaner (mit Modulplan)" there (ZDV's Alma FAQ 10).
 */
export const ALMA_START = ALMA_ORIGIN + ALMA_PATHS.start;
/** Alma's "Belegungen": the exams the student is registered for. */
export const ALMA_ENROLMENTS = ALMA_ORIGIN + ALMA_PATHS.enrollments;
