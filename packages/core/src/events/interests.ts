/**
 * What a student follows and hides among the central dates: the groups of `quellen.json` they follow, and the topics they hide.
 * A date of a group reaches the student only while they follow that group, a date of a hidden topic never does, and a `required`
 * date (Pflicht) passes automatically when it carries a module (relevance decides by the module), belongs to a university-wide
 * group, or belongs to one of the student's departments; another department's `required` date without a module comes only while
 * the student follows that group. Dates without a group reach everyone, subject to their topic.
 */
import type { SourceGroup } from "../central/types";
import { CENTRAL_DEPARTMENT } from "../study/catalog/department";
import type { EventTopic, StudyEvent } from "./types";

export interface Interests {
  followedGroups: ReadonlySet<string>;
  hiddenTopics: ReadonlySet<EventTopic>;
  /**
   * The student's programme is one of the central department's (`inCentralDepartment`); false for another department's programme
   * and for "Mein Studiengang fehlt". Kept alongside `departments` for callers that haven't passed `departments`.
   */
  inDepartment: boolean;
  /**
   * All departments of the student's programme (`departmentsOf(catalog)`). When absent, `inDepartment` decides whether the
   * student belongs to `CENTRAL_DEPARTMENT`.
   */
  departments?: ReadonlySet<string>;
  /**
   * Group id → department id from `quellen.json` (`groupDepartmentsOf`). Groups absent from the map fall back to
   * `DEPARTMENT_GROUPS` → `CENTRAL_DEPARTMENT` so legacy callers without `quellen.json` keep their behaviour.
   */
  groupDepartments?: ReadonlyMap<string, string>;
}

/**
 * The legacy WiWi groups of `quellen.json` v1 (before `fachbereich` existed): the department and its faculty, the examinations
 * office's pages for it, its student council and its student initiatives. Used as the fallback mapping to `CENTRAL_DEPARTMENT`
 * when `quellen.json` omits `fachbereich` or hasn't been loaded yet.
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

/** Followed until the student decides otherwise (legacy defaults): the department, university, examinations office, student council. */
export const DEFAULT_FOLLOWED_GROUPS: readonly string[] = ["fachbereich", "universitaet", "pruefungsamt", "fachschaft"];

const CENTRAL_DEPARTMENT_SET: ReadonlySet<string> = new Set([CENTRAL_DEPARTMENT]);
const EMPTY_DEPARTMENTS: ReadonlySet<string> = new Set();

export type SourceGroupMeta = Pick<SourceGroup, "id" | "kind" | "department">;

/** Maps every department-scoped group of `quellen.json` to its department id; university-wide groups are omitted. */
export function groupDepartmentsOf(
  groups: readonly Pick<SourceGroup, "id" | "department">[],
): ReadonlyMap<string, string> {
  const map = new Map<string, string>();
  for (const group of groups) {
    if (group.department !== undefined) map.set(group.id, group.department);
  }
  return map;
}

/** Whether `groups` contains any group belonging to one of the student's `departments`. */
export function hasDepartmentGroups(
  groups: readonly Pick<SourceGroup, "department">[],
  departments: ReadonlySet<string>,
): boolean {
  return groups.some((group) => group.department !== undefined && departments.has(group.department));
}

function isDefaultDepartmentGroup(group: SourceGroupMeta, departments: ReadonlySet<string>): boolean {
  if (group.department === undefined || !departments.has(group.department)) return false;
  // The faculty page was intentionally opt-in in legacy WiWi defaults (`DEFAULT_FOLLOWED_GROUPS`).
  if (group.id === "wiso-fakultaet") return false;
  return (
    group.kind === "department" ||
    group.kind === "studentCouncil" ||
    group.id === "pruefungsamt" ||
    group.id.startsWith("pruefungsamt-")
  );
}

/**
 * The followed groups from the student's choices (group id → follows). Without an explicit choice: university-wide defaults
 * (`universitaet`), legacy WiWi defaults when `wiwi` is among the student's departments, and any group in `groups` belonging to
 * one of the student's departments with kind `department` (`fachbereich`), `studentCouncil` (`fachschaft`), or an examinations
 * office id (`pruefungsamt` / `pruefungsamt-*`).
 */
export function followedGroups(
  choices: ReadonlyMap<string, boolean>,
  inDepartmentOrDepartments: boolean | ReadonlySet<string>,
  groups?: readonly SourceGroupMeta[],
): ReadonlySet<string> {
  const departments =
    typeof inDepartmentOrDepartments === "boolean"
      ? inDepartmentOrDepartments
        ? CENTRAL_DEPARTMENT_SET
        : EMPTY_DEPARTMENTS
      : inDepartmentOrDepartments;
  const inCentral = departments.has(CENTRAL_DEPARTMENT);
  const followed = new Set(DEFAULT_FOLLOWED_GROUPS.filter((groupId) => inCentral || !DEPARTMENT_GROUPS.has(groupId)));
  if (groups) {
    for (const group of groups) {
      if (isDefaultDepartmentGroup(group, departments)) followed.add(group.id);
    }
  }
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
 * outside a department still gets the exam of a module of that department they take. A `required` date without a module passes
 * automatically when its group is university-wide or belongs to one of the student's departments, and otherwise only when followed.
 */
export function isFollowed(event: StudyEvent, interests: Interests): boolean {
  if (event.topic === "required") {
    if (event.moduleCode !== undefined) return true;
    const depts = studentDepartments(interests);
    if (event.groupId === undefined) return depts.has(CENTRAL_DEPARTMENT);
    const dept = groupDepartment(event.groupId, interests.groupDepartments);
    if (dept !== undefined ? depts.has(dept) : UNIVERSITY_GROUPS.has(event.groupId)) return true;
  }
  if (event.topic !== undefined && interests.hiddenTopics.has(event.topic)) return false;
  return event.groupId === undefined || interests.followedGroups.has(event.groupId);
}

function studentDepartments(interests: Pick<Interests, "inDepartment" | "departments">): ReadonlySet<string> {
  if (interests.departments) return interests.departments;
  return interests.inDepartment ? CENTRAL_DEPARTMENT_SET : EMPTY_DEPARTMENTS;
}

function groupDepartment(
  groupId: string | undefined,
  groupDepartments?: ReadonlyMap<string, string>,
): string | undefined {
  if (groupId === undefined) return undefined;
  const explicit = groupDepartments?.get(groupId);
  if (explicit !== undefined) return explicit;
  return DEPARTMENT_GROUPS.has(groupId) ? CENTRAL_DEPARTMENT : undefined;
}
