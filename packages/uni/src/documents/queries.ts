/**
 * What the app shows of ILIAS: the module list, every folder in ILIAS order with its files, items and page text, the "Neu"
 * filter, the course pages, and marking files as seen. Everything ILIAS lists appears: empty folders and sessions too (marked
 * `empty`), and objects the app doesn't open itself as items to open in ILIAS. Only what left ILIAS goes, unless a file of it is
 * still on the device. Nodes are `module:<code>` / `course:<ref id>` for top folders and container ids below them. What the
 * student hasn't seen besides files (new objects, edited pages and descriptions, `textChanges.ts`) is marked on its row and
 * listed per top folder. The whole view comes from one read of the store, so building it stays linear in the number of rows.
 */
import { toBerlin, type Clock } from "@studium-autopilot/core";

import type { PageBlock } from "../ilias/coursePage";

import { folderKeyOf } from "./report";
import type { DocumentStore } from "./store";
import { type ChangeMark } from "./textChanges";
import { containersIn, documentsIn, isGone, itemsIn, type DocumentTree } from "./tree";
import type { CourseRow, DocumentRow, DocumentStateRow, DocumentStatus } from "./types";
import type {
  ChangeView,
  CoursePageView,
  DocumentView,
  DocumentsView,
  FolderEntry,
  FolderView,
  ModuleFolderView,
} from "./views";
import { datedRows } from "./weekPlan";

import {
  addTally,
  folderState,
  iliasUrlOf,
  itemView,
  listed,
  pageChange,
  sessionOf,
  shown,
  snapshot,
  tally,
  viewOf,
  waiting,
  type Snapshot,
} from "./queriesMetrics";
export { iliasUrlOf };

export function documentStatus(document: DocumentRow, state: DocumentStateRow | null): DocumentStatus {
  if (document.file !== "local") return document.file;
  return state?.seenAt == null ? "new" : "seen";
}

function coursesOf(tree: DocumentTree, key: string): CourseRow[] {
  return [...tree.courses.values()]
    .filter((course) => folderKeyOf(course) === key && tree.containers.get(course.refId)?.parentId === null)
    .sort((a, b) => a.position - b.position);
}

function moduleFolders(snap: Snapshot): ModuleFolderView[] {
  const folders = new Map<string, ModuleFolderView>();
  for (const course of snap.tree.courses.values()) {
    if (snap.tree.containers.get(course.refId)?.parentId !== null) continue;
    const key = folderKeyOf(course);
    const counts = tally(snap, course.refId);
    if (course.removedAt !== null && counts.documents === 0) continue;
    const folder = folders.get(key) ?? {
      key,
      moduleCode: course.moduleCode,
      name: course.topFolder,
      documents: 0,
      newDocuments: 0,
      newVersions: 0,
      newItems: 0,
      textChanges: 0,
      iliasUrl: null,
      pending: false,
    };
    addTally(folder, counts);
    if (course.removedAt === null && waiting(snap, course.refId)) folder.pending = true;
    folders.set(key, folder);
  }
  for (const folder of folders.values()) {
    const courses = coursesOf(snap.tree, folder.key);
    folder.iliasUrl = courses.length === 1 && courses[0] ? iliasUrlOf(snap.tree, courses[0].refId) : null;
  }
  // Modules by code, then the folders of courses without a module by name (code-point order: no Intl in packages).
  const rank = (folder: ModuleFolderView) => (folder.moduleCode ? 0 : 1);
  const label = (folder: ModuleFolderView) => folder.moduleCode ?? folder.name;
  return [...folders.values()].sort(
    (a, b) => rank(a) - rank(b) || (label(a) < label(b) ? -1 : label(a) > label(b) ? 1 : 0),
  );
}

function containerChildren(snap: Snapshot, containerId: string): FolderEntry[] {
  const rows: { position: number; view: FolderEntry }[] = [];
  for (const child of containersIn(snap.tree, containerId)) {
    const counts = tally(snap, child.id);
    const removed = isGone(snap.tree, child.id);
    // Gone from ILIAS: shown only while a file of it is still on the device.
    if (removed && counts.documents === 0) continue;
    rows.push({
      position: child.position,
      view: {
        kind: "folder",
        id: child.id,
        title: child.title,
        name: child.name,
        removed,
        iliasUrl: iliasUrlOf(snap.tree, child.id),
        session: child.type === "sess" ? sessionOf(child.title) : null,
        ...folderState(snap, child),
        ...counts,
      },
    });
  }
  for (const document of documentsIn(snap.tree, containerId)) {
    if (shown(snap.tree, document)) rows.push({ position: document.position, view: viewOf(snap, document) });
  }
  for (const item of itemsIn(snap.tree, containerId)) {
    if (listed(snap.tree, item)) rows.push({ position: item.position, view: itemView(snap, item) });
  }
  return rows.sort((a, b) => a.position - b.position).map((row) => row.view);
}

/** One folder's rows: subfolders (sessions, groups), files and items, in ILIAS order. */
function children(snap: Snapshot, nodeId: string): FolderEntry[] {
  if (!nodeId.startsWith("module:") && !nodeId.startsWith("course:")) return containerChildren(snap, nodeId);
  const courses = coursesOf(snap.tree, nodeId);
  if (courses.length === 1 && courses[0]) return containerChildren(snap, courses[0].refId);
  return courses.flatMap((course): FolderView[] => {
    const root = snap.tree.containers.get(course.refId);
    const counts = tally(snap, course.refId);
    if (!root || (course.removedAt !== null && counts.documents === 0)) return [];
    return [
      {
        kind: "folder",
        id: course.refId,
        title: course.title,
        name: course.subfolder,
        removed: course.removedAt !== null,
        iliasUrl: iliasUrlOf(snap.tree, course.refId),
        session: null,
        ...folderState(snap, root),
        description: course.description,
        ...counts,
      },
    ];
  });
}

function newDocuments(snap: Snapshot): DocumentView[] {
  const when = (view: DocumentView) => Math.max(view.downloadedAt ?? 0, view.newVersion?.at ?? 0);
  return [...snap.tree.documents.values()]
    .filter((document) => shown(snap.tree, document))
    .map((document) => viewOf(snap, document))
    .filter((view) => view.status === "new" || view.newVersion !== null)
    .sort((a, b) => when(b) - when(a));
}

function coursePages(snap: Snapshot): CoursePageView[] {
  const { tree } = snap;
  return [...tree.courses.values()]
    .filter((course) => course.removedAt === null)
    .sort((a, b) => a.position - b.position)
    .flatMap((course) => {
      const root = tree.containers.get(course.refId);
      if (!root || root.parentId !== null) return [];
      const change = pageChange(snap, course.refId);
      // A page emptied since the student last saw it stays until that is seen: the change is counted, and shows what went.
      if (root.page.length === 0 && !change) return [];
      return [
        {
          key: folderKeyOf(course),
          moduleCode: course.moduleCode,
          refId: course.refId,
          name: course.subfolder,
          iliasUrl: iliasUrlOf(tree, course.refId),
          blocks: root.page,
          datedRows: root.listedAt === null ? [] : datedRows(root.page, toBerlin(root.listedAt).date),
          change,
        },
      ];
    });
}

/** Everything the app shows of ILIAS, from one read of the store. */
export async function documentsView(store: DocumentStore): Promise<DocumentsView> {
  const snap = await snapshot(store);
  const modules = moduleFolders(snap);
  const folders = new Map<string, FolderEntry[]>();
  const pages = new Map<string, readonly PageBlock[]>();
  const pageChanges = new Map<string, ChangeMark>();
  const changes: ChangeView[] = [];
  const isRoot = (id: string) => snap.tree.containers.get(id)?.parentId === null;
  const visit = (top: string, nodeId: string): void => {
    if (folders.has(nodeId)) return;
    const rows = children(snap, nodeId);
    folders.set(nodeId, rows);
    for (const row of rows) {
      if (row.change)
        changes.push({ ...row.change, top, node: nodeId, entry: row, courseId: courseOf(snap.tree, row) });
      if (row.kind !== "folder") continue;
      const page = snap.tree.containers.get(row.id)?.page ?? [];
      if (page.length > 0) pages.set(row.id, page);
      const edited = isRoot(row.id) ? null : pageChange(snap, row.id);
      if (edited) {
        pageChanges.set(row.id, edited);
        changes.push({ ...edited, top, node: row.id, entry: row, courseId: courseOf(snap.tree, row) });
      }
      visit(top, row.id);
    }
  };
  for (const module of modules) visit(module.key, module.key);
  const pagesOfCourses = coursePages(snap);
  for (const page of pagesOfCourses) {
    if (page.change) changes.push({ ...page.change, top: page.key, node: page.key, entry: null, courseId: page.refId });
  }
  changes.sort((a, b) => b.at - a.at);
  return {
    modules,
    folders,
    pages,
    newDocuments: newDocuments(snap),
    coursePages: pagesOfCourses,
    pageChanges,
    changes,
  };
}

/** The course of a row: its container's, a document's or an item's. */
function courseOf(tree: DocumentTree, entry: FolderEntry): string {
  if (entry.kind === "folder") return tree.containers.get(entry.id)?.courseId ?? entry.id;
  if (entry.kind === "document") return tree.documents.get(entry.id)?.courseId ?? "";
  return tree.items.get(entry.id)?.courseId ?? "";
}

/** The student opened these files or marked them seen: the acknowledged version becomes the one on disk. */
export async function markSeen(store: DocumentStore, ids: readonly string[], clock: Clock): Promise<number> {
  const now = clock.now();
  let marked = 0;
  for (const id of ids) {
    const document = await store.document(id);
    if (!document) continue;
    const state = await store.state(id);
    const seenSha = document.file === "local" ? document.sha256 : (state?.seenSha ?? null);
    await store.putState({ id, seenAt: now, seenSha, newVersion: null, updatedAt: now });
    if (seenSha) await store.deletePageKeys(id, [seenSha]);
    marked++;
  }
  return marked;
}

/** "Mark module as seen": every file below a node, also for files the student imported through the Files app. */
export async function markFolderSeen(store: DocumentStore, nodeId: string, clock: Clock): Promise<number> {
  const { tree } = await snapshot(store);
  const roots =
    nodeId.startsWith("module:") || nodeId.startsWith("course:")
      ? coursesOf(tree, nodeId).map((course) => course.refId)
      : [nodeId];
  const ids: string[] = [];
  const collect = (containerId: string): void => {
    for (const document of documentsIn(tree, containerId)) if (shown(tree, document)) ids.push(document.id);
    for (const child of containersIn(tree, containerId)) collect(child.id);
  };
  roots.forEach(collect);
  return markSeen(store, ids, clock);
}
