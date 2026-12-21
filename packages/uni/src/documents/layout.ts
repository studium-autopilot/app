/**
 * The top of the tree: one folder per module (`<Code> <catalog title>`), named from the catalog because course titles can carry
 * join passwords. A module with one course holds that course's content directly; with several, each course (or group) gets a
 * subfolder with its ILIAS title. A course without a known module code gets a top folder named after it. Names, once given,
 * stay as long as they still fit, so a rerun never shuffles " (2)" suffixes between courses.
 */
import { catalogModule, catalogModuleInText, type ModuleFacts, type ProgrammeCatalog } from "@studium-autopilot/core";
import type { Membership } from "../ilias/memberships";
import { folderName, isVariantOf, moduleFolderName, nameKey, uniqueName } from "./names";
import { DOCUMENTS_DIR, joinPath } from "./fileSystem";
import { moveLeftovers, relocateRoot, setMoving, type RelocateDeps } from "./relocate";
import { HOUR_MS } from "./schedule";
import { containersIn, documentsIn, rootPath, saveContainer, saveCourse } from "./tree";
import type { ContainerRow, CourseRow, PendingMove } from "./types";

export interface LayoutDeps extends RelocateDeps {
  catalog: ProgrammeCatalog;
  now: number;
}

/** The module of a course: the first code in its title that names a module of the student's catalog (`catalogModuleInText`). */
export function courseModule(title: string, catalog: ProgrammeCatalog): ModuleFacts | null {
  return catalogModuleInText(catalog, title);
}

export function rootContainer(refId: string, type: "crs" | "grp", title: string, now: number): ContainerRow {
  return {
    id: refId,
    courseId: refId,
    parentId: null,
    type,
    title,
    description: "",
    name: "",
    position: 0,
    blockTitle: "",
    hint: "",
    removedAt: null,
    listedAt: null,
    changedAt: null,
    intervalMs: HOUR_MS,
    nextVisitAt: now,
    failures: 0,
    problem: null,
    page: [],
    pageDescription: "",
    listingVersion: 0,
  };
}

async function upsertRoot(deps: LayoutDeps, membership: Membership, position: number): Promise<void> {
  const existing = deps.tree.courses.get(membership.refId);
  const fields = {
    title: membership.title,
    description: membership.description,
    moduleCode: courseModule(membership.title, deps.catalog)?.code ?? null,
    position,
    removedAt: null,
    ...(membership.period ? { period: membership.period } : {}),
  };
  const existingWithoutPeriod = existing ? (({ period: _old, ...rest }) => rest)(existing) : null;
  const row: CourseRow = existingWithoutPeriod
    ? { ...existingWithoutPeriod, ...fields }
    : {
        refId: membership.refId,
        type: membership.type,
        ...fields,
        topFolder: "",
        subfolder: "",
        firstSeenAt: deps.now,
        completeAt: null,
      };
  await saveCourse(deps.store, deps.tree, row);
  const root = deps.tree.containers.get(membership.refId);
  if (!root)
    await saveContainer(
      deps.store,
      deps.tree,
      rootContainer(membership.refId, membership.type, membership.title, deps.now),
    );
  else if (root.title !== membership.title)
    await saveContainer(deps.store, deps.tree, { ...root, title: membership.title });
}

async function markMissing(deps: LayoutDeps, type: "crs" | "grp", listed: ReadonlySet<string>): Promise<number> {
  let removed = 0;
  for (const row of [...deps.tree.courses.values()]) {
    if (row.type !== type || listed.has(row.refId) || row.removedAt !== null) continue;
    await saveCourse(deps.store, deps.tree, { ...row, removedAt: deps.now });
    removed++;
  }
  return removed;
}

/** Applies the courses of an `ok` memberships page; returns how many left it. Groups follow in `placeGroups`. */
export async function applyCourses(deps: LayoutDeps, courses: readonly Membership[]): Promise<number> {
  for (const [index, course] of courses.entries()) await upsertRoot(deps, course, index);
  const removed = await markMissing(deps, "crs", new Set(courses.map((course) => course.refId)));
  await applyLayout(deps);
  return removed;
}

/**
 * Groups of the memberships page become roots of their own unless a crawled course already contains them (tutorial groups sit
 * inside their course). One found inside a course later is moved there by the listing (`reconcile.ts`).
 */
export async function placeGroups(
  deps: LayoutDeps,
  groups: readonly Membership[],
  firstPosition: number,
): Promise<number> {
  const roots = groups.filter((group) => (deps.tree.containers.get(group.refId)?.parentId ?? null) === null);
  for (const [index, group] of roots.entries()) await upsertRoot(deps, group, firstPosition + index);
  const removed = await markMissing(deps, "grp", new Set(roots.map((group) => group.refId)));
  await applyLayout(deps);
  return removed;
}

/** Names of what a course mounted directly in its top folder has there, so a new subfolder never collides with them. */
function mountedNames(deps: LayoutDeps, rows: readonly CourseRow[]): Set<string> {
  const names = new Set<string>();
  for (const row of rows) {
    if (row.subfolder !== "" || row.topFolder === "") continue;
    for (const child of containersIn(deps.tree, row.refId)) names.add(nameKey(child.name));
    for (const child of documentsIn(deps.tree, row.refId)) names.add(nameKey(child.name));
  }
  return names;
}

/** Decides every course's top folder and subfolder and moves what changed. */
export async function applyLayout(deps: LayoutDeps): Promise<void> {
  const rows = [...deps.tree.courses.values()].sort(
    (a, b) => a.firstSeenAt - b.firstSeenAt || (a.refId < b.refId ? -1 : 1),
  );
  const byModule = new Map<string, CourseRow[]>();
  for (const row of rows)
    if (row.moduleCode) byModule.set(row.moduleCode, [...(byModule.get(row.moduleCode) ?? []), row]);

  const placement = new Map<string, { topFolder: string; subfolder: string }>();
  const takenTops = new Set<string>();
  for (const [code, list] of byModule) {
    const topFolder = moduleFolderName(code, catalogModule(deps.catalog, code)?.title ?? "");
    takenTops.add(nameKey(topFolder));
    const taken = list.length > 1 ? mountedNames(deps, list) : new Set<string>();
    for (const row of list) {
      let subfolder = "";
      if (list.length > 1) {
        const desired = folderName(row.title, row.refId);
        const keep = row.subfolder !== "" && isVariantOf(row.subfolder, desired) && !taken.has(nameKey(row.subfolder));
        subfolder = keep ? row.subfolder : uniqueName(desired, taken);
        taken.add(nameKey(subfolder));
      }
      placement.set(row.refId, { topFolder, subfolder });
    }
  }
  for (const row of rows) {
    if (row.moduleCode) continue;
    const desired = folderName(row.title, row.refId);
    const keep = row.topFolder !== "" && isVariantOf(row.topFolder, desired) && !takenTops.has(nameKey(row.topFolder));
    const topFolder = keep ? row.topFolder : uniqueName(desired, takenTops);
    takenTops.add(nameKey(topFolder));
    placement.set(row.refId, { topFolder, subfolder: "" });
  }

  const renamedTops = new Map<string, string>();
  for (const row of rows) {
    const next = placement.get(row.refId);
    if (!next || (next.topFolder === row.topFolder && next.subfolder === row.subfolder)) continue;
    try {
      const moves = row.topFolder !== "";
      // Kept until the row is written, as for any other move (`relocate.ts`): a run killed in between finishes it.
      const pending: PendingMove = { kind: "root", row: { ...row, ...next }, from: rootPath(row) };
      if (moves) {
        await setMoving(deps.store, pending);
        await relocateRoot(deps, row.refId, rootPath(row), rootPath(next), (temp) =>
          setMoving(deps.store, { ...pending, temp }),
        );
      }
      await saveCourse(deps.store, deps.tree, { ...row, ...next });
      if (moves) await setMoving(deps.store, null);
      if (row.topFolder !== "" && nameKey(row.topFolder) !== nameKey(next.topFolder))
        renamedTops.set(row.topFolder, next.topFolder);
    } catch {
      // The rows keep the old place; the next run moves the rest.
    }
  }
  // The student's own files follow their module's folder, once no course is left in the old one (a failed move retries first).
  for (const [from, to] of renamedTops) {
    if ([...deps.tree.courses.values()].some((course) => nameKey(course.topFolder) === nameKey(from))) continue;
    try {
      await moveLeftovers(deps.fs, joinPath(DOCUMENTS_DIR, from), joinPath(DOCUMENTS_DIR, to));
    } catch {
      // What didn't move stays where it was; nothing is lost.
    }
  }
}
