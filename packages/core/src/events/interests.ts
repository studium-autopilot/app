/**
 * What a student follows and hides among the central dates: the groups of `quellen.json` they follow, and the topics they hide.
 * A date of a group reaches the student only while they follow that group, a date of a hidden topic never does, and a `required`
 * date (Pflicht) always does, except a date of the department's about no module for a student outside it. Dates without a group
 * reach everyone, subject to their topic.
 */
import type { EventTopic, StudyEvent } from "./types";

export interface Interests {
  followedGroups: ReadonlySet<string>;
  hiddenTopics: ReadonlySet<EventTopic>;
  /**
   * The student's programme is one of the department's (`inCentralDepartment`); false for another department's programme and for
   * "Mein Studiengang fehlt", whose programme may be any of the university's.
   */
  inDepartment: boolean;
}

/**
 * The groups of `quellen.json` that are the department's (Fachbereich Wirtschaftswissenschaft): the department and its faculty,
 * the examinations office's pages for it, its student council and its student initiatives. The university's own groups and the
 * foundations are for every student. A student outside the department gets their dates only while they follow the group, Pflicht
 * included: "Prüfungsanmeldung Haupttermin" or "Orientierungsprüfung: Frist" mean the department's exams. The faculty is listed
 * because the app can't tell whether such a student's programme belongs to it.
 */
export const DEPARTMENT_GROUPS: ReadonlySet<string> = new Set([
  "fachbereich",
  "wiso-fakultaet",
  "pruefungsamt",
  "fachschaft",
  "inone-consult",
  "bfs-society",
  "ibwlopment",
  "exceed",
  "dialog",
  "rethinking-economics",
  "wiwi-netzwerk",
]);

/** Followed until the student decides otherwise: the department, the university, the examinations office, the student council. */
export const DEFAULT_FOLLOWED_GROUPS: readonly string[] = ["fachbereich", "universitaet", "pruefungsamt", "fachschaft"];

/**
 * The followed groups from the student's choices (group id → follows); a group without a choice follows the default, which for a
 * student outside the department leaves out the department's groups.
 */
export function followedGroups(choices: ReadonlyMap<string, boolean>, inDepartment: boolean): ReadonlySet<string> {
  const followed = new Set(
    DEFAULT_FOLLOWED_GROUPS.filter((groupId) => inDepartment || !DEPARTMENT_GROUPS.has(groupId)),
  );
  for (const [groupId, follows] of choices) {
    if (follows) followed.add(groupId);
    else followed.delete(groupId);
  }
  return followed;
}

/**
 * The groups of `quellen.json` that belong to the whole university or foundations for every student: only their `required` dates
 * reach a student outside the department without following the group, so a newly added department group or an ungrouped central
 * `required` date without a module never leaks to students outside the department.
 */
const UNIVERSITY_GROUPS: ReadonlySet<string> = new Set([
  "universitaet",
  "studium-generale",
  "hochschulsport",
  "ub",
  "fremdsprachen",
  "tcp",
  "career-service",
  "international-office",
  "studienberatung",
  "studienstiftung",
  "sdw",
  "deutschlandstipendium",
]);

/**
 * A `required` date of a module comes whatever its group: relevance decides by the module (`isRelevantEvent`), so a student
 * outside the department still gets the exam of a module of the department's they take.
 */
export function isFollowed(event: StudyEvent, interests: Interests): boolean {
  if (event.topic === "required") {
    if (interests.inDepartment || event.moduleCode !== undefined || isUniversityGroup(event.groupId)) return true;
    if (event.groupId === undefined) return false;
  }
  if (event.topic !== undefined && interests.hiddenTopics.has(event.topic)) return false;
  return event.groupId === undefined || interests.followedGroups.has(event.groupId);
}

function isUniversityGroup(groupId: string | undefined): boolean {
  return groupId !== undefined && UNIVERSITY_GROUPS.has(groupId);
}
