/**
 * What of a student's plan stands in a portal the app doesn't read (`Portal.holds`: Moses-Med's timetable, the faculty's exam
 * dates in SIMED or ZAMED). Lists that would hold it say so there, since an empty day isn't a free one. Pure.
 */
import { campusDirectory, type ModuleFacts, type Portal, type ProgrammeCatalog } from "@studium-autopilot/core";

export interface PlanElsewhere {
  timetable?: Portal;
  exams?: Portal;
}

export function planElsewhere(catalog: ProgrammeCatalog): PlanElsewhere {
  const { portals } = campusDirectory(catalog);
  const holding = (what: Portal["holds"]) => portals.find((portal) => portal.holds === what);
  const timetable = holding("timetable");
  const exams = holding("exams");
  return { ...(timetable ? { timetable } : {}), ...(exams ? { exams } : {}) };
}

/** Whether the faculty examines a Leistung itself, by what its plan says of it: not the PJ, a Famulatur or Erste Hilfe. */
export const facultyExamines = ({ assessment }: Pick<ModuleFacts, "assessment">): boolean =>
  /prüfung|Klausur|Theorie|OSCE/i.test(assessment) && !/keine eigene Prüfung/.test(assessment);

/** The sentence each list says it with; null where the app has everything itself. */
export function elsewhereText({ timetable, exams }: PlanElsewhere, place: "week" | "day" | "exams"): string | null {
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
