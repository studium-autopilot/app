/**
 * What a student follows and hides among the central dates: the groups of `quellen.json` they follow, and the topics they hide.
 * A date of a group reaches the student only while they follow that group, a date of a hidden topic never does, and a `required`
 * date (Pflicht) passes automatically when it carries a module (relevance decides by the module), belongs to a university-wide
 * group, or belongs to one of the student's departments; another department's `required` date without a module comes only while
 * the student follows that group. Non-`required` dates without a group reach everyone, subject to their topic; ungrouped
 * `required` dates without a module reach only `CENTRAL_DEPARTMENT` so they never fail open outside it.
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
   * Group id → department id (or `null` for university-wide) from `quellen.json` (`groupDepartmentsOf`). When present and
   * non-empty, only groups in this map can auto-pass as `required`: `null` (university-wide) or a department of the student's.
   * Unknown groups fail closed and require explicit follow. When absent or empty (offline / legacy callers), `DEPARTMENT_GROUPS`
   * map to `CENTRAL_DEPARTMENT` and `LEGACY_UNIVERSITY_GROUPS` map to university-wide; unknown groups still fail closed.
   */
  groupDepartments?: ReadonlyMap<string, string | null>;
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

/**
 * The legacy university-wide groups of `quellen.json` v1, used as the fallback when `quellen.json` hasn't been loaded yet so
 * offline / legacy callers recognise university-wide required dates without auto-passing unknown department group ids.
 */
const LEGACY_UNIVERSITY_GROUPS: ReadonlySet<string> = new Set([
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

/** Followed until the student decides otherwise (legacy defaults): the department, university, examinations office, student council. */
export const DEFAULT_FOLLOWED_GROUPS: readonly string[] = ["fachbereich", "universitaet", "pruefungsamt", "fachschaft"];

const CENTRAL_DEPARTMENT_SET: ReadonlySet<string> = new Set([CENTRAL_DEPARTMENT]);
const EMPTY_DEPARTMENTS: ReadonlySet<string> = new Set();

export type SourceGroupMeta = Pick<SourceGroup, "id" | "kind" | "department">;

/**
 * Maps every group of `quellen.json` to its department id, or `null` when university-wide (`department === undefined`).
 * Preserving university-wide groups as `null` distinguishes explicit `fachbereich: "alle"` (including on legacy ids like
 * `pruefungsamt`) from unknown / not-yet-loaded groups.
 */
export function groupDepartmentsOf(
  groups: readonly Pick<SourceGroup, "id" | "department">[],
): ReadonlyMap<string, string | null> {
  const map = new Map<string, string | null>();
  for (const group of groups) {
    map.set(group.id, group.department ?? null);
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
 * The followed groups from the student's choices (group id → follows). When `groups` is provided and non-empty, defaults are
 * derived from `groups`: university-wide `"universitaet"`, any university-wide group in `DEFAULT_FOLLOWED_GROUPS` (such as a
 * university-wide `pruefungsamt`), and any group belonging to one of the student's `departments` with kind `department`
 * (`fachbereich`), `studentCouncil` (`fachschaft`), or an examinations office id (`pruefungsamt` / `pruefungsamt-*`). When
 * `groups` is absent or empty, falls back to `DEFAULT_FOLLOWED_GROUPS` filtered by `DEPARTMENT_GROUPS` for WiWi.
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
  const followed = new Set<string>();
  if (groups && groups.length > 0) {
    const uni = groups.find((group) => group.id === "universitaet");
    if (!uni || uni.department === undefined || departments.has(uni.department)) followed.add("universitaet");
    for (const group of groups) {
      if (isDefaultDepartmentGroup(group, departments)) followed.add(group.id);
      else if (group.department === undefined && DEFAULT_FOLLOWED_GROUPS.includes(group.id)) followed.add(group.id);
    }
  } else {
    const inCentral = departments.has(CENTRAL_DEPARTMENT);
    for (const groupId of DEFAULT_FOLLOWED_GROUPS) {
      if (inCentral || !DEPARTMENT_GROUPS.has(groupId)) followed.add(groupId);
    }
  }
  for (const [groupId, follows] of choices) {
    if (follows) followed.add(groupId);
    else followed.delete(groupId);
  }
  return followed;
}

/**
 * A `required` date of a module comes whatever its group: relevance decides by the module (`isRelevantEvent`), so a student
 * outside a department still gets the exam of a module of that department they take. A `required` date without a module passes
 * automatically when its group is known to be university-wide or belongs to one of the student's departments; ungrouped
 * `required` dates without a module reach only `CENTRAL_DEPARTMENT` so they never fail open outside it, and unknown or other
 * departments' groups fail closed and come only while followed.
 */
export function isFollowed(event: StudyEvent, interests: Interests): boolean {
  if (event.topic === "required") {
    if (event.moduleCode !== undefined) return true;
    const depts = studentDepartments(interests);
    if (event.groupId === undefined) return depts.has(CENTRAL_DEPARTMENT);
    const scope = groupScope(event.groupId, interests.groupDepartments);
    if (scope === null || (scope !== undefined && depts.has(scope))) return true;
  }
  if (event.topic !== undefined && interests.hiddenTopics.has(event.topic)) return false;
  return event.groupId === undefined || interests.followedGroups.has(event.groupId);
}

/**
 * Whether a central date speaks for `CENTRAL_DEPARTMENT` or the whole university, for a reader who is no one in particular (the
 * connector's public dates): its group is the department's, university-wide or none. An unknown group is left out, as in
 * `isFollowed`. `groupDepartments` as `Interests` has it.
 */
export function isCentralDepartmentDate(
  event: Pick<StudyEvent, "groupId">,
  groupDepartments?: ReadonlyMap<string, string | null>,
): boolean {
  if (event.groupId === undefined) return true;
  const scope = groupScope(event.groupId, groupDepartments);
  return scope === null || scope === CENTRAL_DEPARTMENT;
}

function studentDepartments(interests: Pick<Interests, "inDepartment" | "departments">): ReadonlySet<string> {
  if (interests.departments) return interests.departments;
  return interests.inDepartment ? CENTRAL_DEPARTMENT_SET : EMPTY_DEPARTMENTS;
}

/**
 * Resolves a group id for `required`-event scoping: `null` = known university-wide, `string` = department id,
 * `undefined` = unknown (fails closed, never auto-passes).
 */
function groupScope(groupId: string, groupDepartments?: ReadonlyMap<string, string | null>): string | null | undefined {
  if (groupDepartments && groupDepartments.size > 0) {
    return groupDepartments.has(groupId) ? (groupDepartments.get(groupId) ?? null) : undefined;
  }
  if (DEPARTMENT_GROUPS.has(groupId)) return CENTRAL_DEPARTMENT;
  if (LEGACY_UNIVERSITY_GROUPS.has(groupId)) return null;
  return undefined;
}
