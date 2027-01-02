/**
 * What of a student's plan the app can't have (`Portal.holds`): the timetable of a degree taught wholly in another town. Lists that
 * would hold it say so there, since an empty day isn't a free one. Pure.
 */
import { campusDirectory, type Portal, type ProgrammeCatalog } from "@studium-autopilot/core";

export interface PlanElsewhere {
  timetable?: Portal;
}

export function planElsewhere(catalog: ProgrammeCatalog): PlanElsewhere {
  const timetable = campusDirectory(catalog).portals.find((portal) => portal.holds === "timetable");
  return timetable ? { timetable } : {};
}

/** The sentence each list says it with; null where the app has everything itself. */
export function elsewhereText({ timetable }: PlanElsewhere, place: "week" | "day"): string | null {
  if (!timetable) return null;
  const free = "Ein Tag ohne Eintrag ist deshalb nicht frei.";
  if (!timetable.at) return `Dein Stundenplan steht in ${timetable.name}, nicht in dieser App. ${free}`;
  if (place === "day") return `Kurse in ${timetable.at} stehen nicht in dieser App. ${free}`;
  return `Dein Studium findet ganz in ${timetable.at} statt. Stundenplan, Räume und Mensa dort hat diese App nicht. ${free}`;
}
