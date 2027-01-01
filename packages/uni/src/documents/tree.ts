/**
 * The rows of one store loaded into memory with a parent index, and the paths they imply. Paths are never stored: a document's
 * path is `Documents/<top folder>/<course subfolder>/<container names…>/<file name>`, so renaming a folder in ILIAS changes one
 * row and one directory on disk. Items (forums, tests, links, …) have no file and so no path.
 */
import { DOCUMENTS_DIR, joinPath } from "./fileSystem";
import { nameKey } from "./names";
import type { DocumentStore } from "./store";
import type { ContainerRow, CourseRow, DocumentRow, ItemRow } from "./types";

export interface DocumentTree {
  readonly courses: Map<string, CourseRow>;
  readonly containers: Map<string, ContainerRow>;
  readonly documents: Map<string, DocumentRow>;
  readonly items: Map<string, ItemRow>;
  /** Container id → ids of its child containers, documents and items. */
  readonly childContainers: Map<string, Set<string>>;
  readonly childDocuments: Map<string, Set<string>>;
  readonly childItems: Map<string, Set<string>>;
}

/** A container chain longer than this is broken data (a cycle), not ILIAS. */
export const MAX_DEPTH = 64;

export function buildTree(rows: {
  courses: CourseRow[];
  containers: ContainerRow[];
  documents: DocumentRow[];
  items?: ItemRow[];
}): DocumentTree {
  const tree: DocumentTree = {
    courses: new Map(rows.courses.map((row) => [row.refId, row])),
    containers: new Map(),
    documents: new Map(),
    items: new Map(),
    childContainers: new Map(),
    childDocuments: new Map(),
    childItems: new Map(),
  };
  for (const row of rows.containers) setContainer(tree, row);
  for (const row of rows.documents) setDocument(tree, row);
  for (const row of rows.items ?? []) setItem(tree, row);
  return tree;
}

export async function loadTree(store: DocumentStore): Promise<DocumentTree> {
  const [courses, containers, documents, items] = await Promise.all([
    store.courses(),
    store.containers(),
    store.documents(),
    store.items(),
  ]);
  return buildTree({ courses, containers, documents, items });
}

function link(
  index: Map<string, Set<string>>,
  parentId: string | null,
  id: string,
  previous: string | null | undefined,
): void {
  if (previous !== undefined && previous !== null) index.get(previous)?.delete(id);
  if (parentId === null) return;
  const set = index.get(parentId) ?? new Set<string>();
  set.add(id);
  index.set(parentId, set);
}

export function setContainer(tree: DocumentTree, row: ContainerRow): void {
  link(tree.childContainers, row.parentId, row.id, tree.containers.get(row.id)?.parentId);
  tree.containers.set(row.id, row);
}

export function setDocument(tree: DocumentTree, row: DocumentRow): void {
  link(tree.childDocuments, row.parentId, row.id, tree.documents.get(row.id)?.parentId);
  tree.documents.set(row.id, row);
}

export function setItem(tree: DocumentTree, row: ItemRow): void {
  link(tree.childItems, row.parentId, row.id, tree.items.get(row.id)?.parentId);
  tree.items.set(row.id, row);
}

const byPosition = <T extends { position: number; id: string }>(a: T, b: T) =>
  a.position - b.position || (a.id < b.id ? -1 : 1);

export function containersIn(tree: DocumentTree, parentId: string): ContainerRow[] {
  return Array.from(tree.childContainers.get(parentId) ?? [], (id) => tree.containers.get(id))
    .filter((row): row is ContainerRow => row !== undefined)
    .sort(byPosition);
}

export function documentsIn(tree: DocumentTree, parentId: string): DocumentRow[] {
  return Array.from(tree.childDocuments.get(parentId) ?? [], (id) => tree.documents.get(id))
    .filter((row): row is DocumentRow => row !== undefined)
    .sort(byPosition);
}

export function itemsIn(tree: DocumentTree, parentId: string): ItemRow[] {
  return Array.from(tree.childItems.get(parentId) ?? [], (id) => tree.items.get(id))
    .filter((row): row is ItemRow => row !== undefined)
    .sort(byPosition);
}

/** `Documents/<top>/<sub>` of a course root, from its course row. */
export function rootPath(course: Pick<CourseRow, "topFolder" | "subfolder">): string {
  return joinPath(DOCUMENTS_DIR, course.topFolder, course.subfolder);
}

export function containerPath(tree: DocumentTree, id: string): string | null {
  const names: string[] = [];
  let current = tree.containers.get(id);
  for (let depth = 0; current && depth < MAX_DEPTH; depth++) {
    if (current.parentId === null) {
      const course = tree.courses.get(current.id);
      return course ? joinPath(rootPath(course), ...names.reverse()) : null;
    }
    names.push(current.name);
    current = tree.containers.get(current.parentId);
  }
  return null;
}

/** Where the document's file is (or will be once downloaded), null for a broken chain. */
export function documentPath(tree: DocumentTree, id: string): string | null {
  const document = tree.documents.get(id);
  const folder = document ? containerPath(tree, document.parentId) : null;
  return document && folder !== null ? joinPath(folder, document.name) : null;
}

/** Whether its file is on the device, also while a newer version of it loads: then `file` says "downloading". */
export const hasFile = (document: Pick<DocumentRow, "sha256">): boolean => document.sha256 !== null;

/** A document keeps its name unless it left ILIAS without ever being on disk. */
export function holdsName(document: DocumentRow): boolean {
  return document.removedAt === null || hasFile(document);
}

/** Name keys of the entries in a container's directory, without `exceptId`. */
export function takenNames(tree: DocumentTree, parentId: string, exceptId: string | null = null): Set<string> {
  const taken = new Set<string>();
  for (const row of containersIn(tree, parentId)) if (row.id !== exceptId) taken.add(nameKey(row.name));
  for (const row of documentsIn(tree, parentId))
    if (row.id !== exceptId && holdsName(row)) taken.add(nameKey(row.name));
  return taken;
}

/** True when the container, an ancestor or its course left ILIAS: the crawl no longer visits it. */
export function isGone(tree: DocumentTree, containerId: string): boolean {
  let current = tree.containers.get(containerId);
  for (let depth = 0; current && depth < MAX_DEPTH; depth++) {
    if (current.removedAt !== null) return true;
    if (current.parentId === null) {
      const course = tree.courses.get(current.id);
      return !course || course.removedAt !== null;
    }
    current = tree.containers.get(current.parentId);
  }
  return true;
}

export async function saveCourse(store: DocumentStore, tree: DocumentTree, row: CourseRow): Promise<void> {
  await store.putCourse(row);
  tree.courses.set(row.refId, row);
}

export async function saveContainer(store: DocumentStore, tree: DocumentTree, row: ContainerRow): Promise<void> {
  await store.putContainer(row);
  setContainer(tree, row);
}

export async function saveItem(store: DocumentStore, tree: DocumentTree, row: ItemRow): Promise<void> {
  await store.putItem(row);
  setItem(tree, row);
}

/**
 * Applies `patch` to the stored row rather than to the tree's copy: an on-tap download may have changed the file fields since
 * the tree was loaded. The tree follows the result.
 */
export async function patchDocument(
  store: DocumentStore,
  tree: DocumentTree,
  id: string,
  patch: Partial<DocumentRow>,
): Promise<DocumentRow> {
  const current = (await store.document(id)) ?? tree.documents.get(id);
  if (!current) throw new Error("patchDocument: unknown document");
  const next: DocumentRow = { ...current, ...patch, id };
  await store.putDocument(next);
  setDocument(tree, next);
  return next;
}

export async function insertDocument(store: DocumentStore, tree: DocumentTree, row: DocumentRow): Promise<void> {
  await store.putDocument(row);
  setDocument(tree, row);
}

export async function deleteDocument(store: DocumentStore, tree: DocumentTree, id: string): Promise<void> {
  await store.deleteDocument(id);
  const row = tree.documents.get(id);
  if (row) tree.childDocuments.get(row.parentId)?.delete(id);
  tree.documents.delete(id);
}
