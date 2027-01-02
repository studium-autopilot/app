/**
 * The words `study_progress` puts beside its numbers: notes a result carries only where they apply, and the names of a degree's
 * parts. The tools' descriptions and hints stay in text.ts.
 */
import { campusDirectory, type PartRole } from "@studium-autopilot/core";

/** Sentences a result carries only where they apply, so that its numbers aren't read as more than they are. */
export const NOTES = {
  moduleDeadlines:
    "Not an Orientierungsprüfung: deadlines the regulations set for passing certain modules (Fristmodule).",
  mixedOrientation:
    "Each part has its own rule and deadline (orientation.parts): orientierungspruefung is an Orientierungsprüfung; " +
    "module_deadlines are deadlines for single modules (Fristmodule), not an Orientierungsprüfung.",
  partsLeftOut:
    "Computed without parts_left_out, which the app doesn't have yet: current, outlook and needs aren't the degree's Gesamtnote.",
  ectsPartsLeftOut:
    "Computed without parts_left_out, which the app doesn't have yet: done and required aren't the full degree's ECTS.",
  punkte:
    'scale "punkte": juristische Punkte, 0 to 18, higher is better, passed from 4. They are not German grades (1,0 to 5,0): give ' +
    "them in Punkte and never convert them.",
  proofs:
    "A Staatsexamen has no ECTS: proofs counts the Leistungen its regulations ask for, one each. The total is the app's own count, " +
    "not an official number, and says nothing about admission to a state exam, which the state's office decides (in law the " +
    "Landesjustizprüfungsamt, in medicine and dentistry the Landesprüfungsamt).",
  stateExams:
    "stateExamApplication: the day an application for that state exam (part) has to have arrived. stateExamLatest: the last study " +
    "semester the university's Studienordnung names for it; whoever may miss it should ask the faculty.",
  noGesamtnote: "The regulations form no Gesamtnote: every state exam keeps its own grade. Never average them.",
  intermediateExam:
    "Unless a part of the Orientierungsprüfung was failed, the dates of orientation and intermediateExam are the last possible day, a repeat included. The regulations ask for the " +
    "Orientierungsprüfung by the end of study semester 2 and the Zwischenprüfung by the end of study semester 4, so tell the " +
    "student that semester too where it ends before the date. The app doesn't know in which semester a part was failed: after a failed " +
    "part of the Orientierungsprüfung, and only there, orientation's date is the outer limit. That repeat belongs to the study " +
    "semester right after the failure, so say that the last day can be a semester earlier and that the Prüfungsamt knows it.",
  examsApart:
    "There is no Gesamtnote until every exam it is made of has a grade: give each exam's own grade by its name, never as the Gesamtnote.",
  noOverall:
    "There is no Gesamtnote: the Prüfungsordnungen don't set how a Fachnote in Punkte counts in it; the Prüfungsamt decides. Give each part's " +
    "Fachnote (grade.parts) on its own scale; never convert, combine or average them into one.",
} as const;

/** Where lessons or the faculty's exams are kept in a portal the app doesn't read (medicine): an empty day isn't a free one. */
export function elsewhereNote(programme: string): string | undefined {
  const { portals } = campusDirectory(programme);
  const timetable = portals.find((portal) => portal.holds === "timetable")?.name;
  if (timetable === undefined) return undefined;
  const exams = portals.find((portal) => portal.holds === "exams")?.name;
  return (
    `The student's courses are in ${timetable}${exams ? ` and the faculty's exams in ${exams}` : ""}, which the app doesn't read: ` +
    "never call a day without entries free, and name these portals. State exam dates are in the app."
  );
}

/** A degree's parts as `study_progress` names them, in the terms the student's regulations use. */
export const PART_ROLE_NAMES: Readonly<Record<PartRole, string>> = {
  major: "Hauptfach",
  minor: "Nebenfach",
  subject: "Zweites Fach",
  education: "Bildungswissenschaften",
};
