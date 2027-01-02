/**
 * What of a student's plan stands in a portal the app doesn't read (`Portal.holds`: Moses-Med's timetable, the faculty's exam
 * dates in SIMED or ZAMED, the files of Pharmazie's courses in Moodle). Lists that would hold it say so there, since an empty day isn't a free one. Pure.
 */
import {
  campusDirectory,
  trackRules,
  type ModuleFacts,
  type Portal,
  type ProgrammeCatalog,
  type TrackChoice,
} from "@studium-autopilot/core";

export interface PlanElsewhere {
  timetable?: Portal;
  exams?: Portal;
  documents?: Portal;
}

export function planElsewhere(catalog: ProgrammeCatalog): PlanElsewhere {
  const { portals } = campusDirectory(catalog);
  const holding = (what: Portal["holds"]) => portals.find((portal) => portal.holds === what);
  const timetable = holding("timetable");
  const exams = holding("exams");
  const documents = holding("documents");
  return { ...(timetable ? { timetable } : {}), ...(exams ? { exams } : {}), ...(documents ? { documents } : {}) };
}

/** What the university login brings for the programme: "Unterlagen, Stundenplan und Postfach", less what is elsewhere. */
export function loginBrings(catalog: ProgrammeCatalog): string {
  const { timetable, documents } = planElsewhere(catalog);
  const before = [documents ? null : "Unterlagen", timetable ? null : "Stundenplan"].filter(Boolean).join(", ");
  return before ? `${before} und Postfach` : "Postfach";
}

/** What the login brings to Heute, as its card says it: Pharmazie's files aren't in ILIAS, Medizin's timetable isn't in Alma. */
export function loginCardText(catalog: ProgrammeCatalog): string {
  const { timetable, documents } = planElsewhere(catalog);
  if (documents) return "Mit deinem Uni-Login kommen dein Stundenplan aus Alma und dein Postfach dazu.";
  return `Mit deinem Uni-Login kommen Abgaben und Unterlagen aus ILIAS${timetable ? "" : " und dein Stundenplan aus Alma"} dazu.`;
}

/** Whether the faculty examines a Leistung itself, by what its plan says of it: not the PJ, a Famulatur or Erste Hilfe. */
export const facultyExamines = ({ assessment }: Pick<ModuleFacts, "assessment">): boolean =>
  /prüfung|Klausur|Theorie|OSCE/i.test(assessment) && !/keine eigene Prüfung/.test(assessment);

/** Whether an exam may still get a date: in a programme with state exams those of the state and what the faculty examines, no Famulatur. */
export function awaitsExam(catalog: ProgrammeCatalog, track: TrackChoice, module: ModuleFacts): boolean {
  const { stateExams } = trackRules(catalog, track);
  if (!stateExams || facultyExamines(module)) return true;
  return stateExams.some((exam) => exam.module === module.code && exam.decidedBy !== "university");
}

/** The sentence each list says it with; null where the app has everything itself. */
export function elsewhereText(
  { timetable, exams, documents }: PlanElsewhere,
  place: "week" | "day" | "exams" | "documents",
): string | null {
  if (place === "documents")
    return documents
      ? `Die Unterlagen deiner Kurse liegen meist in ${documents.name}, und das liest diese App nicht. Lade sie dort herunter und füge sie hier als eigene Dateien hinzu.`
      : null;
  if (place === "exams")
    return exams
      ? `Prüfungstermine und Anmeldungen der Fakultät stehen in ${exams.name}, nicht in dieser App. Hier stehen deine Staatsprüfungen.`
      : null;
  if (!timetable) return null;
  const free = "Ein Tag ohne Eintrag ist deshalb nicht frei.";
  if (place === "day")
    return `Kurse${exams ? ` und Prüfungen` : ""} stehen in ${timetable.name}${exams ? ` und ${exams.name}` : ""}, nicht in dieser App. ${free}`;
  return `Dein Stundenplan steht in ${timetable.name}, nicht in dieser App. ${free} Hier findest du deine Nachweise, Staatsprüfungen mit ihren Fristen, Regeln und Kontakte.`;
}
