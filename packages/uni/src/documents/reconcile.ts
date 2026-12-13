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
import { fullDescription } from "./description";
import { markItemsRemoved, upsertItem } from "./itemRows";
import { documentFileName, folderName, isVariantOf, nameKey, uniqueName, type NamingCatalog } from "./names";
import { relocateContainer, relocateDocument, type RelocateDeps } from "./relocate";
import { HOUR_MS } from "./schedule";
import { adoptPredecessor, findPredecessor } from "./successor";
import { noteNew, noteText, watchesChanges, type ChangeNote } from "./textChanges";
import {
  containersIn,
  documentsIn,
  holdsName,
  insertDocument,
  patchDocument,
  saveContainer,
  takenNames,
  type DocumentTree,
} from "./tree";
import type { ContainerRow, ContainerType, DocumentRow } from "./types";

/** What naming a file needs beside moving it: the student's catalog (`documentFileName`). */
export interface NamingDeps extends RelocateDeps {
  catalog: NamingCatalog;
}

export interface ListingDeps extends NamingDeps {
  now: number;
}

/**
 * Raise when a listing keeps more than before, so every container is listed again once. It covers items, descriptions and page
 * texts, media pools as folders of their own (2), the captions under a pool's objects (3), where the links in page texts lead
 * (4), the link of a section the teacher made a link (5), and a container's full description from its own page (6).
 */
export const LISTING_VERSION = 6;

/**
 * The oldest listing version whose texts and items a listing now compares like for like: 4 and 5 only added link targets,
 * which change detection doesn't compare, so a container last listed under 3 still records what changed since (`watchesChanges`).
 * Raise it with `LISTING_VERSION` when a new version reads text or items differently.
 */
export const CHANGES_COMPARABLE_SINCE = 3;

/**
 * The oldest listing version that read a container's description from its own page. Version 6 only replaces the parent's cut list
 * text with the full text it began, which is no edit, so only that switch waits for it: page texts and items stay comparable
 * since `CHANGES_COMPARABLE_SINCE`, and a container last listed under an older version takes its own description as the baseline.
 */
export const PAGE_DESCRIPTIONS_SINCE = 6;

export interface ListingResult {
  /** Something was added, removed, renamed, moved or uploaded again: the container's interval starts over at 1 h. */
  changed: boolean;
  /** Documents seen for the first time (successors of removed ones are not new). */
  added: string[];
  removed: string[];
  /** Page videos in this listing: their URLs carry a token that is fresh only now. */
  freshVideos: string[];
  /** A group that was a root turned out to sit inside this course: the layout needs a rerun. */
  layoutChanged: boolean;
}

const CONTAINER_TYPES: ReadonlySet<string> = new Set<ContainerType>(["fold", "grp", "sess", "copa", "mep", "mepfold"]);

/** Folders and files the sync can open; ILIAS lists some objects without a link (closed groups). */
type LinkedItem = ContainerItem & { url: string };
const isLinked = (item: ContainerItem): item is LinkedItem => item.url !== null;

/**
 * A page video's id is its file name (`mob:<name>`), so it is made unique per page; every other id (a ref id, a file id, a media
 * pool's `mep:<pool>:<item>`) is unique already.
 */
export function documentIdOf(item: ContainerItem, containerId: string): string {
  return item.type === "mob" && item.id.startsWith("mob:") ? `${item.id}@${containerId}` : item.id;
}

/** The container a listed item is, by its ref id, or a pool folder by its node id; null for anything else. */
function containerIdOf(item: LinkedItem): string | null {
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

function listingFields(container: ContainerRow, item: LinkedItem, position: number) {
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

export function newDocumentRow(container: ContainerRow, item: LinkedItem, id: string, position: number, now: number): DocumentRow {
  return {
    id, type: item.type === "mob" ? "mob" : "file", extension: item.extension, name: "", firstSeenAt: now,
    file: "remote", downloadStartedAt: null, sha256: null, bytes: null, fileModifiedAt: null, fileListing: null, downloadedAt: null,
    oversize: false, failures: 0, retryAt: 0, deletedAt: null, ...listingFields(container, item, position),
  };
}

/** A subtree that moved to another course (a group root found inside a course): its files take that course's module code. */
async function moveToCourse(deps: NamingDeps, containerId: string, courseId: string): Promise<void> {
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
    if (!(await relocateDocument(deps, document.id, { courseId, name }))) await patchDocument(deps.store, deps.tree, document.id, { courseId });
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

async function upsertContainer(deps: ListingDeps, note: ChangeNote | null, parent: ContainerRow, item: ContainerItem, id: string, position: number) {
  const title = item.session?.stableTitle || item.title;
  const hint = item.properties.join(" | ");
  const existing = deps.tree.containers.get(id);
  const description = fullDescription(item.description, existing?.pageDescription ?? "");
  const fields = {
    courseId: parent.courseId, parentId: parent.id, type: item.type as ContainerType, title, description, position,
    blockTitle: item.blockTitle, hint,
  };
  if (!existing) {
    const name = uniqueName(folderName(title, id), takenNames(deps.tree, parent.id));
    await saveContainer(deps.store, deps.tree, {
      id, ...fields, name, removedAt: null, listedAt: null, changedAt: null, intervalMs: HOUR_MS, nextVisitAt: deps.now, failures: 0,
      problem: null, page: [], pageDescription: "", listingVersion: 0,
    });
    await noteNew(note, id, parent.courseId);
    return { changed: true, layout: false };
  }
  await noteText(note, "description", id, parent.courseId, existing.description, description);
  const wasRoot = existing.parentId === null;
  const moved = existing.parentId !== parent.id;
  const renamed = existing.title !== title;
  const reappeared = existing.removedAt !== null;
  const next: ContainerRow = { ...existing, ...fields, removedAt: null };
  if (hint !== existing.hint || reappeared) next.nextVisitAt = Math.min(existing.nextVisitAt, deps.now);
  if (!moved && !renamed) {
    await saveContainer(deps.store, deps.tree, next);
    return { changed: reappeared || hint !== existing.hint, layout: false };
  }
  const taken = takenNames(deps.tree, parent.id, id);
  next.name = !renamed && existing.name !== "" && !taken.has(nameKey(existing.name)) ? existing.name : uniqueName(folderName(title, id), taken);
  if (!(await relocateContainer(deps, existing, next))) return { changed: false, layout: false };
  if (existing.courseId !== parent.courseId) await moveToCourse(deps, id, parent.courseId);
  if (wasRoot) {
    await deps.store.deleteCourse(id);
    deps.tree.courses.delete(id);
  }
  return { changed: true, layout: wasRoot };
}

/** Applies a listed item to a known document; returns whether that counts as a change. */
async function updateDocument(deps: ListingDeps, note: ChangeNote | null, container: ContainerRow, existing: DocumentRow, item: LinkedItem, position: number) {
  await noteText(note, "description", existing.id, container.courseId, existing.description, item.description);
  const patch: Partial<DocumentRow> = listingFields(container, item, position);
  const newUpload = existing.listing !== patch.listing;
  if (newUpload) Object.assign(patch, { oversize: false, failures: 0, retryAt: 0 });
  // Until the first download the planned name follows the listing's extension; after it, the download's.
  if (existing.sha256 === null) patch.extension = item.extension;
  const extension = patch.extension ?? existing.extension;
  const moved = existing.parentId !== container.id;
  const renamed = existing.title !== item.title || extension !== existing.extension;
  const reappeared = existing.removedAt !== null;
  let name = existing.name;
  if (moved || renamed || reappeared) {
    const taken = takenNames(deps.tree, container.id, existing.id);
    const desired = documentFileName(deps.tree.courses.get(container.courseId)?.moduleCode ?? null, item.title, extension, existing.id, deps.catalog);
    if (renamed || taken.has(nameKey(name))) name = uniqueName(desired, taken);
  }
  if (moved || name !== existing.name) {
    if (!(await relocateDocument(deps, existing.id, { ...patch, name }))) return false;
  } else {
    await patchDocument(deps.store, deps.tree, existing.id, patch);
  }
  return moved || renamed || reappeared || newUpload;
}

async function markRemoved(deps: ListingDeps, container: ContainerRow, containers: ReadonlySet<string>, documents: ReadonlySet<string>) {
  const removed: string[] = [];
  let changed = false;
  for (const child of containersIn(deps.tree, container.id)) {
    if (containers.has(child.id) || child.removedAt !== null) continue;
    await saveContainer(deps.store, deps.tree, { ...child, removedAt: deps.now });
    changed = true;
  }
  for (const document of documentsIn(deps.tree, container.id)) {
    if (documents.has(document.id) || document.removedAt !== null) continue;
    await patchDocument(deps.store, deps.tree, document.id, { removedAt: deps.now });
    removed.push(document.id);
  }
  return { changed: changed || removed.length > 0, removed };
}

/** Sessions shown expanded on a course page: a file that isn't known there yet makes the session due now. */
async function applyHints(deps: ListingDeps, tree: DocumentTree, hints: readonly ContainerItem[]): Promise<void> {
  for (const hint of hints) {
    const session = tree.containers.get(hint.parentSessionRefId ?? "");
    if (!session || session.removedAt !== null || session.nextVisitAt <= deps.now) continue;
    const known = tree.documents.get(documentIdOf(hint, session.id));
    if (known && known.parentId === session.id && known.listing === listingKey(hint)) continue;
    await saveContainer(deps.store, tree, { ...session, nextVisitAt: deps.now });
  }
}

export async function applyListing(deps: ListingDeps, container: ContainerRow, items: readonly ContainerItem[]): Promise<ListingResult> {
  const result: ListingResult = { changed: false, added: [], removed: [], freshVideos: [], layoutChanged: false };
  const listedContainers = new Set<string>();
  const listedDocuments = new Set<string>();
  const listedItems = new Set<string>();
  const fresh: { item: LinkedItem; id: string; position: number }[] = [];
  const hints: ContainerItem[] = [];
  const note: ChangeNote | null = watchesChanges(deps.tree, container, CHANGES_COMPARABLE_SINCE) ? { store: deps.store, now: deps.now } : null;
  for (const [position, item] of items.entries()) {
    const containerId = isLinked(item) ? containerIdOf(item) : null;
    if (item.parentSessionRefId !== null) {
      hints.push(item);
    } else if (item.refId !== null && item.refId === container.id) {
      continue; // the page itself
    } else if (containerId !== null) {
      listedContainers.add(containerId);
      const outcome = await upsertContainer(deps, note, container, item, containerId, position);
      result.changed ||= outcome.changed;
      result.layoutChanged ||= outcome.layout;
    } else if (isLinked(item) && (item.kind === "file" || (item.type === "mob" && item.kind === "video"))) {
      const id = documentIdOf(item, container.id);
      if (listedDocuments.has(id)) continue;
      listedDocuments.add(id);
      if (item.type === "mob") result.freshVideos.push(id);
      const existing = deps.tree.documents.get(id);
      if (!existing) fresh.push({ item, id, position });
      else if (await updateDocument(deps, note, container, existing, item, position)) result.changed = true;
    } else {
      // Groups one can't enter (join page or no link), videos on another host, a media pool's objects, and every type the app
      // doesn't open itself.
      const id = documentIdOf(item, container.id);
      listedItems.add(id);
      if (await upsertItem(deps.store, deps.tree, note, container, { ...item, id }, position)) result.changed = true;
    }
  }
  const gone = await markRemoved(deps, container, listedContainers, listedDocuments);
  result.removed = gone.removed;
  result.changed ||= gone.changed;
  if (await markItemsRemoved(deps.store, deps.tree, container, listedItems, deps.now)) result.changed = true;
  for (const { item, id, position } of fresh) {
    const row = newDocumentRow(container, item, id, position, deps.now);
    const predecessor = findPredecessor(deps.tree, container.id, row, deps.now);
    if (predecessor) {
      await adoptPredecessor(deps, row, predecessor);
    } else {
      const moduleCode = deps.tree.courses.get(container.courseId)?.moduleCode ?? null;
      row.name = uniqueName(documentFileName(moduleCode, item.title, item.extension, id, deps.catalog), takenNames(deps.tree, container.id));
      await insertDocument(deps.store, deps.tree, row);
      result.added.push(id);
    }
    result.changed = true;
  }
  await applyHints(deps, deps.tree, hints);
  return result;
}
