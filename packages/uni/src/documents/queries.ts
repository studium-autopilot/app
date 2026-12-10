/**
 * What the app shows of ILIAS: the module list, every folder in ILIAS order with its files, items and page text, the "Neu"
 * filter, the course pages, and marking files as seen. Everything ILIAS lists appears: empty folders and sessions too (marked
 * `empty`), and objects the app doesn't open itself as items to open in ILIAS. Only what left ILIAS goes, unless a file of it is
 * still on the device. Nodes are `module:<code>` / `course:<ref id>` for top folders and container ids below them. What the
 * student hasn't seen besides files (new objects, edited pages and descriptions, `textChanges.ts`) is marked on its row and
 * listed per top folder. The whole view comes from one read of the store, so building it stays linear in the number of rows.
 */
import { toBerlin, type Clock } from "@studium-autopilot/core";
import { containerTarget, containerUrl } from "../ilias/client";
import type { PageBlock } from "../ilias/coursePage";
import { parseSessionTitle } from "../ilias/values";
import { itemFacts } from "./itemFacts";
import { isVisitable } from "./reconcile";
import { folderKeyOf } from "./report";
import type { DocumentStore } from "./store";
import { changeId, changeMark, rowChange, type ChangeMark } from "./textChanges";
import { containersIn, documentPath, documentsIn, holdsName, isGone, itemsIn, loadTree, type DocumentTree } from "./tree";
import type { ChangeRow, ContainerRow, CourseRow, DocumentRow, DocumentStateRow, DocumentStatus, ItemRow } from "./types";
import type { ChangeView, CoursePageView, DocumentView, DocumentsView, FolderEntry, FolderView, ItemView, ModuleFolderView, Tally } from "./views";
import { datedRows } from "./weekPlan";

export function documentStatus(document: DocumentRow, state: DocumentStateRow | null): DocumentStatus {
  if (document.file !== "local") return document.file;
  return state?.seenAt == null ? "new" : "seen";
}

interface Snapshot {
  tree: DocumentTree;
  states: Map<string, DocumentStateRow>;
  /** Folder counts, computed once per container. */
  tallies: Map<string, Tally>;
  /** Files, items and page texts below a container, computed once per container. */
  contents: Map<string, number>;
  /** Whether a container or one below it waits for its first listing, computed once per container. */
  waiting: Map<string, boolean>;
  /** Open changes by id (`textChanges.ts`). */
  changes: Map<string, ChangeRow>;
}

async function snapshot(store: DocumentStore): Promise<Snapshot> {
  const [tree, states, changes] = await Promise.all([loadTree(store), store.states(), store.changes()]);
  return {
    tree, states: new Map(states.map((state) => [state.id, state])), tallies: new Map(), contents: new Map(), waiting: new Map(),
    changes: new Map(changes.map((change) => [change.id, change])),
  };
}

/** The open page change of a container, with what differs. */
function pageChange(snap: Snapshot, containerId: string): ChangeMark | null {
  const row = snap.changes.get(changeId("page", containerId));
  return row ? changeMark(row, snap.tree.containers.get(containerId)?.page ?? []) : null;
}

/** ILIAS's page of a container: the address the crawl itself uses. */
export function iliasUrlOf(tree: DocumentTree, containerId: string): string | null {
  const row = tree.containers.get(containerId);
  const target = row ? containerTarget(row) : null;
  return target ? containerUrl(target) : null;
}

/** The stored title of a session is its stable dated title ("2026-10-12, 10:15 - 11:45: Sitzung 1"). */
function sessionOf(title: string): FolderView["session"] {
  const session = parseSessionTitle(title, null);
  return session && { date: session.date, startMinute: session.startMinute, endDate: session.endDate, endMinute: session.endMinute, title: session.title };
}

/** Listed documents: not gone from ILIAS without a local file. */
function shown(tree: DocumentTree, document: DocumentRow): boolean {
  return holdsName(document) && (document.file === "local" || !isGone(tree, document.parentId));
}

function viewOf({ tree, states, changes }: Snapshot, document: DocumentRow): DocumentView {
  const state = states.get(document.id) ?? null;
  return {
    kind: "document", id: document.id, title: document.title, name: document.name,
    moduleCode: tree.courses.get(document.courseId)?.moduleCode ?? null, path: documentPath(tree, document.id),
    status: documentStatus(document, state), newVersion: document.file === "local" ? (state?.newVersion ?? null) : null,
    removed: document.removedAt !== null || isGone(tree, document.parentId), extension: document.extension,
    size: document.bytes ?? document.size, modifiedDate: document.modifiedDate, blockTitle: document.blockTitle,
    description: document.description, properties: document.properties, downloadedAt: document.downloadedAt,
    iliasUrl: iliasUrlOf(tree, document.parentId), change: rowChange(changes, document.id, document.description),
  };
}

/** Items still listed in a folder that is still in ILIAS. */
const listed = (tree: DocumentTree, item: ItemRow) => item.removedAt === null && !isGone(tree, item.parentId);

function itemView({ tree, changes }: Snapshot, item: ItemRow): ItemView {
  return {
    kind: "item", id: item.id, type: item.type, title: item.title, description: item.description, properties: item.properties,
    iliasUrl: item.url ?? iliasUrlOf(tree, item.parentId), ownLink: item.url !== null, blockTitle: item.blockTitle,
    change: rowChange(changes, item.id, item.description),
    facts: itemFacts(item.properties, toBerlin(tree.containers.get(item.parentId)?.listedAt ?? 0).date),
  };
}

/** Never listed: what it holds is unknown. A session without material is never fetched, and isn't. */
const neverRead = (row: ContainerRow) => row.listedAt === null && isVisitable(row);

/**
 * The last listing found a page the readers don't know, or ILIAS refused one never read (no access, not found, another host): it
 * may hold more than shown, and ILIAS shows it.
 */
const unreadableRow = (row: ContainerRow) => row.problem === "unknown" || (neverRead(row) && row.problem !== null);

function contentOf(snap: Snapshot, containerId: string): number {
  const known = snap.contents.get(containerId);
  if (known !== undefined) return known;
  snap.contents.set(containerId, 0);
  const { tree } = snap;
  let count = (tree.containers.get(containerId)?.page.length ?? 0) > 0 ? 1 : 0;
  count += documentsIn(tree, containerId).filter((document) => shown(tree, document)).length;
  count += itemsIn(tree, containerId).filter((item) => listed(tree, item)).length;
  for (const child of containersIn(tree, containerId)) {
    count += contentOf(snap, child.id) + (unreadableRow(child) && !isGone(tree, child.id) ? 1 : 0);
  }
  snap.contents.set(containerId, count);
  return count;
}

/**
 * The container or one below it waits for its first listing, so what it holds is unknown: never "leer", nor "keine Unterlagen".
 * One whose first listing failed is `unreadable` instead, or a folder ILIAS keeps closed would wait forever.
 */
function waiting(snap: Snapshot, containerId: string): boolean {
  const known = snap.waiting.get(containerId);
  if (known !== undefined) return known;
  snap.waiting.set(containerId, false);
  const { tree } = snap;
  const row = tree.containers.get(containerId);
  const unread = row !== undefined && neverRead(row) && row.problem === null;
  const result = unread || containersIn(tree, containerId).some((child) => !isGone(tree, child.id) && waiting(snap, child.id));
  snap.waiting.set(containerId, result);
  return result;
}

/** Folder fields from its container row; a session without material is never fetched, and counts as read. */
function folderState(snap: Snapshot, row: ContainerRow): Pick<FolderView, "description" | "empty" | "unreadable" | "pending" | "change"> {
  const unreadable = unreadableRow(row);
  const pending = waiting(snap, row.id);
  return {
    description: row.description, empty: !pending && !unreadable && contentOf(snap, row.id) === 0, unreadable, pending,
    change: rowChange(snap.changes, row.id, row.description),
  };
}

/**
 * What a row's own change adds to its folder's counts: a new item, or any edited description. A new folder counts by what is new
 * in it (`tally`), or as one new object where nothing in it is: an empty one, or one with only a link, would else go unnoticed in
 * a folder that stays closed.
 */
function countChange(total: Tally, change: ChangeMark | null, item: boolean): void {
  if (change?.kind === "new" && item) total.newItems++;
  else if (change?.kind === "description") total.textChanges++;
}

function addTally(total: Tally, sub: Tally): void {
  total.documents += sub.documents;
  total.newDocuments += sub.newDocuments;
  total.newVersions += sub.newVersions;
  total.newItems += sub.newItems;
  total.textChanges += sub.textChanges;
}

function tally(snap: Snapshot, containerId: string): Tally {
  const known = snap.tallies.get(containerId);
  if (known) return known;
  const ownPage = snap.changes.has(changeId("page", containerId)) ? 1 : 0;
  const total: Tally = { documents: 0, newDocuments: 0, newVersions: 0, newItems: 0, textChanges: ownPage };
  snap.tallies.set(containerId, total);
  for (const document of documentsIn(snap.tree, containerId)) {
    if (!shown(snap.tree, document)) continue;
    const view = viewOf(snap, document);
    total.documents++;
    if (view.status === "new") total.newDocuments++;
    if (view.newVersion) total.newVersions++;
    countChange(total, view.change, false);
  }
  for (const item of itemsIn(snap.tree, containerId)) {
    if (listed(snap.tree, item)) countChange(total, rowChange(snap.changes, item.id, item.description), true);
  }
  for (const child of containersIn(snap.tree, containerId)) {
    const sub = tally(snap, child.id);
    addTally(total, sub);
    if (isGone(snap.tree, child.id)) continue;
    const change = rowChange(snap.changes, child.id, child.description);
    if (change?.kind === "new" && sub.newDocuments + sub.newVersions + sub.newItems + sub.textChanges === 0) total.newItems++;
    else countChange(total, change, false);
  }
  return total;
}

/** Course roots shown under a top folder, in memberships order. */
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
      key, moduleCode: course.moduleCode, name: course.topFolder, documents: 0, newDocuments: 0, newVersions: 0, newItems: 0, textChanges: 0,
      iliasUrl: null, pending: false,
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
  return [...folders.values()].sort((a, b) => rank(a) - rank(b) || (label(a) < label(b) ? -1 : label(a) > label(b) ? 1 : 0));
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
        kind: "folder", id: child.id, title: child.title, name: child.name, removed, iliasUrl: iliasUrlOf(snap.tree, child.id),
        session: child.type === "sess" ? sessionOf(child.title) : null, ...folderState(snap, child), ...counts,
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
    return [{
      kind: "folder", id: course.refId, title: course.title, name: course.subfolder, removed: course.removedAt !== null,
      iliasUrl: iliasUrlOf(snap.tree, course.refId), session: null, ...folderState(snap, root), description: course.description, ...counts,
    }];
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
      return [{
        key: folderKeyOf(course), moduleCode: course.moduleCode, refId: course.refId, name: course.subfolder,
        iliasUrl: iliasUrlOf(tree, course.refId), blocks: root.page,
        datedRows: root.listedAt === null ? [] : datedRows(root.page, toBerlin(root.listedAt).date), change,
      }];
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
      if (row.change) changes.push({ ...row.change, top, node: nodeId, entry: row, courseId: courseOf(snap.tree, row) });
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
  return { modules, folders, pages, newDocuments: newDocuments(snap), coursePages: pagesOfCourses, pageChanges, changes };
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
  const roots = nodeId.startsWith("module:") || nodeId.startsWith("course:") ? coursesOf(tree, nodeId).map((course) => course.refId) : [nodeId];
  const ids: string[] = [];
  const collect = (containerId: string): void => {
    for (const document of documentsIn(tree, containerId)) if (shown(tree, document)) ids.push(document.id);
    for (const child of containersIn(tree, containerId)) collect(child.id);
  };
  roots.forEach(collect);
  return markSeen(store, ids, clock);
}
