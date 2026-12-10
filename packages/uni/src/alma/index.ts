/** Alma: the login, runs that always log out, the timetable feed link, the page "Belegungen". Spec: docs/uni-access.md. */
export { almaPasswordLogin, createAlma, createRunQueue, type Alma, type AlmaDeps, type AlmaResult, type RunQueue } from "./session";
export type { AlmaEnrollments, AlmaExamEntry, AlmaExamStatus, AlmaOtherEntry } from "./enrollments";
