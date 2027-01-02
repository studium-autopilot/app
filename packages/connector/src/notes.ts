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
    "Unless a part was failed, the dates of orientation and intermediateExam are the last possible day, a repeat included. The regulations ask for the " +
    "Orientierungsprüfung by the end of study semester 2 and the Zwischenprüfung by the end of study semester 4, so tell the " +
    "student that semester too where it ends before the date; after a failed part it can be the same day. The app doesn't know in " +
    "which semester a part was failed and counts from the Studienplan or today: after a failed part never call the date the last " +
    "possible day, say that it can be earlier and that the Prüfungsamt knows it.",
  languageSemesters:
    "The date of intermediateExam is the last day for the Zwischenprüfung without languages to catch up on: each of Latinum, Graecum " +
    "and Hebraicum learnt during the study moves it a semester, two at most. It is meant for the end of study semester 4, needs all " +
    "three languages, and is registered at the Geschäftsstelle Examen, not in Alma. Never say what happens after the date: the " +
    "Prüfungsausschuss decides, and the Studiendekanat helps.",
  noOverall:
    "There is no Gesamtnote: the Prüfungsordnungen don't set how a Fachnote in Punkte counts in it; the Prüfungsamt decides. Give each part's " +
    "Fachnote (grade.parts) on its own scale; never convert, combine or average them into one.",
} as const;

/** What of a joint degree the app can't have: the partner university's courses and files (Medizintechnik, Pflege). */
export function partnerNote(programme: string): string | undefined {
  const shared = campusDirectory(programme).portals.find((portal) => portal.partner && portal.holds === "timetable");
  if (!shared?.partner) return undefined;
  const { name, also, unsure } = shared.partner;
  return (
    `This degree is run with the ${name}. Its courses${also ? ` and the ${also}` : ""} ` +
    (unsure
      ? "and files may be missing here: no public source says whether Alma and the Tübingen ILIAS have them. "
      : `are in ${shared.name} and its files in its own ILIAS, which the app doesn't read. All exams are registered in Alma. `) +
    "Never call a day without entries free or a module without documents one without any; say what may be missing."
  );
}

/**
 * Where lessons or the faculty's exams are kept in a portal the app doesn't read (medicine), or a partner university's share of a
 * joint degree is (`partnerNote`): an empty day isn't a free one.
 */
export function elsewhereNote(programme: string): string | undefined {
  const partner = partnerNote(programme);
  if (partner !== undefined) return partner;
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
