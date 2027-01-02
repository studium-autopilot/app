/**
 * What of a student's plan stands in a portal the app doesn't read (`Portal.holds`: Moses-Med's timetable, the faculty's exam
 * dates in SIMED or ZAMED) or in the partner university's (`Portal.partner`: Stuttgart's C@MPUS and ILIAS). Lists that would hold it say so there, since an empty day isn't a free one. Pure.
 */
import { campusDirectory, type ModuleFacts, type Portal, type ProgrammeCatalog } from "@studium-autopilot/core";

export interface PlanElsewhere {
  timetable?: Portal;
  exams?: Portal;
  /** The other university's share of a joint degree: its courses and their files. The rest is in Alma and ILIAS as everybody's. */
  partner?: NonNullable<Portal["partner"]> & { timetable: Portal; documents: Portal };
}

export function planElsewhere(catalog: ProgrammeCatalog): PlanElsewhere {
  const { portals } = campusDirectory(catalog);
  const holding = (what: Portal["holds"]) => portals.find((portal) => portal.holds === what && !portal.partner);
  const timetable = holding("timetable");
  const exams = holding("exams");
  const shared = portals.filter((portal) => portal.partner);
  const courses = shared.find((portal) => portal.holds === "timetable");
  const files = shared.find((portal) => portal.holds === "documents");
  return {
    ...(timetable ? { timetable } : {}),
    ...(exams ? { exams } : {}),
    ...(courses?.partner ? { partner: { ...courses.partner, timetable: courses, documents: files ?? courses } } : {}),
  };
}

/** Whether the faculty examines a Leistung itself, by what its plan says of it: not the PJ, a Famulatur or Erste Hilfe. */
export const facultyExamines = ({ assessment }: Pick<ModuleFacts, "assessment">): boolean =>
  /prüfung|Klausur|Theorie|OSCE/i.test(assessment) && !/keine eigene Prüfung/.test(assessment);

/** The sentence each list says it with; null where the app has everything itself. */
export function elsewhereText(
  { timetable, exams, partner }: PlanElsewhere,
  place: "week" | "day" | "exams" | "documents",
): string | null {
  if (place === "documents") return partner ? partnerFiles(partner) : null;
  if (place === "exams")
    return exams
      ? `Prüfungstermine und Anmeldungen der Fakultät stehen in ${exams.name}, nicht in dieser App. Hier stehen deine Staatsprüfungen.`
      : null;
  if (partner) return partnerCourses(partner);
  if (!timetable) return null;
  const free = "Ein Tag ohne Eintrag ist deshalb nicht frei.";
  if (place === "day")
    return `Kurse${exams ? ` und Prüfungen` : ""} stehen in ${timetable.name}${exams ? ` und ${exams.name}` : ""}, nicht in dieser App. ${free}`;
  return `Dein Stundenplan steht in ${timetable.name}, nicht in dieser App. ${free} Hier findest du deine Nachweise, Staatsprüfungen mit ihren Fristen, Regeln und Kontakte.`;
}

type Partner = NonNullable<PlanElsewhere["partner"]>;

/** Under every week and day, as the app can't tell which one has a course of the other university. */
function partnerCourses({ name, also, unsure, timetable }: Partner): string {
  const courses = `Kurse an der ${name}${also ? ` und ${also}` : ""}`;
  const where = unsure
    ? "stehen vielleicht nicht in Alma und fehlen dann hier"
    : `stehen in ${timetable.name}, nicht in dieser App`;
  return `${courses} ${where}. Ein Tag ohne Eintrag ist deshalb nicht unbedingt frei.`;
}

function partnerFiles({ name, unsure, documents }: Partner): string {
  return unsure
    ? `Unterlagen von der ${name} liegen vielleicht nicht im ILIAS der Uni Tübingen und fehlen dann hier. Füge sie als eigene Dateien hinzu.`
    : `Unterlagen von der ${name} liegen in ${documents.name}, und das liest diese App nicht. Lade sie dort herunter und füge sie hier als eigene Dateien hinzu.`;
}

/** At the login of the first start, before a student takes what it brings for everything. */
export const partnerLoginText = ({ name, unsure }: Partner): string =>
  unsure
    ? `Was nur in Systemen der ${name} steht, kommt damit nicht.`
    : `Kurse und Unterlagen der ${name} kommen damit nicht.`;

/** On the page of a module only the other university teaches; its exam is in Alma as every other. */
export const partnerModuleText = ({ name, timetable }: Partner): string =>
  `Dieses Modul lehrt die ${name}: Zeiten und Räume stehen in ${timetable.name}. Zur Prüfung meldest du dich in Alma an.`;
