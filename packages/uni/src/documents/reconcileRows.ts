/** Row construction, listing keys, and former-root relocation helpers for document reconciliation. */
/**
 * Applies one `ok` listing of a container: new folders and files, renames and moves (same id, new title or parent), newer uploads
 * (change date, size or version differ), and what is gone. Only an `ok` listing may say something is gone; the caller never
 * calls this for `unknown`, `login`, `no-access` or an unavailable server. Gone means `removedAt`: rows and files stay.
 *
 * Everything else a listing shows becomes an item row (`itemRows.ts`), with the same rule for what is gone. Items ILIAS shows
 * expanded under a session on a course page are not children of the course: they only make the session due. New objects and
 * edited descriptions are noted for the student (`textChanges.ts`) once the container is past its baseline.
 */
import type { ContainerItem } from "../ilias/items";

import { documentFileName, isVariantOf, uniqueName } from "./names";
import { relocateDocument } from "./relocate";

import { containersIn, documentsIn, holdsName, patchDocument, saveContainer, takenNames } from "./tree";
import type { ContainerRow, ContainerType, DocumentRow } from "./types";

/** What naming a file needs beside moving it: the student's catalog (`documentFileName`). */
import type { NamingDeps } from "./reconcile";

export type LinkedItem = ContainerItem & { url: string };

const CONTAINER_TYPES: ReadonlySet<string> = new Set<ContainerType>(["fold", "grp", "sess", "copa", "mep", "mepfold"]);

export const isLinked = (item: ContainerItem): item is LinkedItem => item.url !== null;

/**
 * A page video's id is its file name (`mob:<name>`), so it is made unique per page; every other id (a ref id, a file id, a media
 * pool's `mep:<pool>:<item>`) is unique already.
 */
export function documentIdOf(item: ContainerItem, containerId: string): string {
  return item.type === "mob" && item.id.startsWith("mob:") ? `${item.id}@${containerId}` : item.id;
}

/** The container a listed item is, by its ref id, or a pool folder by its node id; null for anything else. */
export function containerIdOf(item: LinkedItem): string | null {
  if (!CONTAINER_TYPES.has(item.type) || item.member === false) return null;
  return item.type === "mepfold" ? item.id : item.refId;
}

/** What changes when a file is uploaded again: change date, size, version. */
export function listingKey(item: ContainerItem): string {
  return [item.modified?.date ?? "", item.modified?.minute ?? "", item.size ?? "", item.version ?? ""].join("|");
}

/** Sessions without any property had empty info pages in every measurement, so they are not fetched until they show one. */
export function isVisitable(row: ContainerRow): boolean {
  return row.removedAt === null && (row.type !== "sess" || row.hint !== "");
}

export function listingFields(container: ContainerRow, item: LinkedItem, position: number) {
  return {
    courseId: container.courseId,
    parentId: container.id,
    title: item.title,
    url: item.url,
    description: item.description,
    properties: item.properties,
    size: item.size,
    modifiedDate: item.modified?.date ?? null,
    listing: listingKey(item),
    position,
    blockTitle: item.blockTitle,
    removedAt: null,
  };
}

export function newDocumentRow(
  container: ContainerRow,
  item: LinkedItem,
  id: string,
  position: number,
  now: number,
): DocumentRow {
  return {
    id,
    type: item.type === "mob" ? "mob" : "file",
    extension: item.extension,
    name: "",
    firstSeenAt: now,
    file: "remote",
    downloadStartedAt: null,
    sha256: null,
    bytes: null,
    fileModifiedAt: null,
    fileListing: null,
    downloadedAt: null,
    oversize: false,
    failures: 0,
    retryAt: 0,
    deletedAt: null,
    ...listingFields(container, item, position),
  };
}

/** A subtree that moved to another course (a group root found inside a course): its files take that course's module code. */
export async function moveToCourse(deps: NamingDeps, containerId: string, courseId: string): Promise<void> {
  const moduleCode = deps.tree.courses.get(courseId)?.moduleCode ?? null;
  for (const child of containersIn(deps.tree, containerId)) {
    await saveContainer(deps.store, deps.tree, { ...child, courseId });
    await moveToCourse(deps, child.id, courseId);
  }
  for (const document of documentsIn(deps.tree, containerId)) {
    const desired = documentFileName(moduleCode, document.title, document.extension, document.id, deps.catalog);
    if (!holdsName(document) || isVariantOf(document.name, desired)) {
      await patchDocument(deps.store, deps.tree, document.id, { courseId });
      continue;
    }
    const name = uniqueName(desired, takenNames(deps.tree, containerId, document.id));
    if (!(await relocateDocument(deps, document.id, { courseId, name })))
      await patchDocument(deps.store, deps.tree, document.id, { courseId });
  }
}

/**
 * Former roots a listing found inside another course whose course row is still there: the run was killed between the move and
 * `upsertContainer`'s last steps. Their subtree takes the new course and the row goes, as that run would have done. A root of a
 * course has no parent, so a course whose root has one is such a leftover. True when any was settled (the layout runs again).
 */
export async function settleFormerRoots(deps: NamingDeps): Promise<boolean> {
  let settled = false;
  for (const course of [...deps.tree.courses.values()]) {
    const root = deps.tree.containers.get(course.refId);
    if (!root || root.parentId === null) continue;
    await moveToCourse(deps, root.id, root.courseId);
    await deps.store.deleteCourse(course.refId);
    deps.tree.courses.delete(course.refId);
    settled = true;
  }
  return settled;
}
