/**
 * What the crawl learns besides files: the module of every ILIAS object it knows, for the ILIAS calendar's deadlines and dates
 * (`objectModules`), and the student's groups from the memberships page, which the timetable's "my group" matches
 * (`myIliasGroups`). Titles and descriptions stay on the device, never on the lock screen.
 */
import {
  catalogModuleInText,
  formatSemesterName,
  moduleCodeInText,
  type CourseMembership,
  type GroupDate,
  type IsoDate,
  type ModuleCode,
  type ProgrammeCatalog,
  type SemesterName,
} from "@studium-autopilot/core";
import type { Membership } from "../ilias/memberships";
import { parseSessionTitle } from "../ilias/values";
import type { DocumentStore } from "./store";
import { MAX_DEPTH } from "./tree";
import type { ContainerRow, CourseRow, GroupRow } from "./types";

/** The groups of an `ok` memberships page replace the stored ones, when they changed. */
export async function saveGroups(store: DocumentStore, groups: readonly Membership[]): Promise<void> {
  const rows = groups.map(({ refId, title, description, descriptionLines, heading, period }): GroupRow => ({
    refId,
    title,
    description: descriptionLines ?? description,
    heading,
    ...(period ? { period } : {}),
  }));
  if (JSON.stringify(await store.groups()) !== JSON.stringify(rows)) await store.putGroups(rows);
}

/**
 * ILIAS ref id → module code for everything the crawl knows: course roots by their own code, folders, sessions and groups
 * (container rows) and items such as exercises through their course. The ILIAS calendar links its entries to these refs.
 */
export async function objectModules(store: DocumentStore): Promise<Map<string, ModuleCode>> {
  const [courses, containers, items] = await Promise.all([store.courses(), store.containers(), store.items()]);
  const codes = new Map(courses.map((course) => [course.refId, course.moduleCode]));
  const modules = new Map<string, ModuleCode>();
  for (const row of [...containers, ...items]) {
    const code = codes.get(row.courseId);
    if (code && /^\d+$/.test(row.id)) modules.set(row.id, code);
  }
  return modules;
}

export interface IliasGroup {
  refId: string;
  title: string;
  description: string;
  moduleCode: ModuleCode | null;
  semester: SemesterName | null;
  period: { start: IsoDate; end: IsoDate } | null;
  /** The dated sessions the crawl found inside the group. */
  dates: readonly GroupDate[];
}

/** The group a row lies in, however deep; null outside one or where a folder in between left ILIAS: only that folder is marked. */
function groupAbove(rows: ReadonlyMap<string, ContainerRow>, row: ContainerRow): string | null {
  let current: ContainerRow | undefined = row;
  for (let depth = 0; current && depth < MAX_DEPTH; depth++) {
    if (current.type === "grp") return current.id;
    if (current.removedAt !== null) return null;
    current = current.parentId === null ? undefined : rows.get(current.parentId);
  }
  return null;
}

/** The sessions inside each group by the group's ref id; one over several days is no weekly date. */
function datesByGroup(containers: readonly ContainerRow[]): Map<string, GroupDate[]> {
  const rows = new Map(containers.map((row) => [row.id, row]));
  const dates = new Map<string, GroupDate[]>();
  for (const row of containers) {
    const session = row.type === "sess" ? parseSessionTitle(row.title, null) : null;
    if (!session || session.startMinute === null || session.endMinute === null) continue;
    const { date, startMinute, endDate, endMinute } = session;
    if (endDate !== null && endDate !== date) continue;
    const group = groupAbove(rows, row);
    if (group) dates.set(group, [...(dates.get(group) ?? []), { date, startMinute, endMinute }]);
  }
  return dates;
}

function courseModuleCode(
  course: Pick<CourseRow, "title" | "moduleCode">,
  catalog: ProgrammeCatalog,
): ModuleCode | null {
  return catalogModuleInText(catalog, course.title)?.code ?? course.moduleCode;
}

/**
 * The student's ILIAS groups, as listed on the memberships page. The module code comes from the course the crawl found the group
 * in (re-read against `catalog` so a switch of programme or PO applies at once), else from the title or the heading (usually the
 * group's course): a code the student's catalog has in either (`catalogModuleInText`), else the first distinctive code in either.
 * The semester from the heading, title or description.
 */
export async function myIliasGroups(store: DocumentStore, catalog: ProgrammeCatalog): Promise<IliasGroup[]> {
  const [groups, containers, courses] = await Promise.all([store.groups(), store.containers(), store.courses()]);
  const courseOf = new Map(containers.map((container) => [container.id, container.courseId]));
  const codes = new Map(courses.map((course) => [course.refId, courseModuleCode(course, catalog)]));
  const dates = datesByGroup(containers);
  const own = (text: string) => catalogModuleInText(catalog, text)?.code ?? null;
  return groups.map(({ refId, title, description, heading, period }) => ({
    refId,
    title,
    description,
    moduleCode:
      codes.get(courseOf.get(refId) ?? "") ??
      own(title) ??
      own(heading) ??
      moduleCodeInText(title) ??
      moduleCodeInText(heading),
    semester: semesterOfHeading(heading) ?? semesterOfHeading(title) ?? semesterOfHeading(description),
    period: period ?? null,
    dates: dates.get(refId) ?? [],
  }));
}

/**
 * The student's ILIAS courses and groups with a module, for "Dieses Semester": the courses still on the memberships page with
 * the semester their title names and their period (their titles re-read against `catalog`), and the groups as `myIliasGroups`
 * reads them. Which semester they count in is the study rules' call (`semesterModules`): students stay members of old courses.
 */
export async function iliasMemberships(store: DocumentStore, catalog: ProgrammeCatalog): Promise<CourseMembership[]> {
  const courses = (await store.courses()).filter((course) => course.type === "crs" && course.removedAt === null);
  const groups = await myIliasGroups(store, catalog);
  return [
    ...courses.flatMap((course) => {
      const moduleCode = courseModuleCode(course, catalog);
      return moduleCode
        ? [{ moduleCode, semester: semesterOfHeading(course.title), period: course.period ?? null }]
        : [];
    }),
    ...groups.flatMap((group) =>
      group.moduleCode ? [{ moduleCode: group.moduleCode, semester: group.semester, period: group.period }] : [],
    ),
  ];
}

/** The semester a heading or title names ("Wintersemester 2026/27", "WiSe 26/27", "WS26/27", "SoSe 2027", "SS 2027"), else null. */
export function semesterOfHeading(heading: string): SemesterName | null {
  const winter = /\b(?:Wintersemester|WiSe|WS)\s*(\d{2}|\d{4})\s*\/\s*(\d{2}|\d{4})\b/i.exec(heading);
  if (winter) return formatSemesterName({ term: "winter", year: fullYear(winter[1] ?? "") });
  const summer = /\b(?:Sommersemester|SoSe|SS)\s*(\d{2}|\d{4})\b/i.exec(heading);
  return summer ? formatSemesterName({ term: "summer", year: fullYear(summer[1] ?? "") }) : null;
}

const fullYear = (digits: string) => (digits.length === 2 ? 2000 + Number(digits) : Number(digits));
