/** Snapshot loading, item views, and recursive folder metrics for document queries. */
/**
 * What the app shows of ILIAS: the module list, every folder in ILIAS order with its files, items and page text, the "Neu"
 * filter, the course pages, and marking files as seen. Everything ILIAS lists appears: empty folders and sessions too (marked
 * `empty`), and objects the app doesn't open itself as items to open in ILIAS. Only what left ILIAS goes, unless a file of it is
 * still on the device. Nodes are `module:<code>` / `course:<ref id>` for top folders and container ids below them. What the
 * student hasn't seen besides files (new objects, edited pages and descriptions, `textChanges.ts`) is marked on its row and
 * listed per top folder. The whole view comes from one read of the store, so building it stays linear in the number of rows.
 */
import { toBerlin } from "@studium-autopilot/core";
import { containerTarget, containerUrl } from "../ilias/client";

import { parseSessionTitle } from "../ilias/values";
import { itemFacts } from "./itemFacts";
import { isVisitable } from "./reconcile";

import type { DocumentStore } from "./store";
import { changeId, changeMark, rowChange, type ChangeMark } from "./textChanges";
import {
  containersIn,
  documentPath,
  documentsIn,
  holdsName,
  isGone,
  itemsIn,
  loadTree,
  type DocumentTree,
} from "./tree";
import type { ChangeRow, ContainerRow, DocumentRow, DocumentStateRow, ItemRow } from "./types";
import type { DocumentView, FolderView, ItemView, Tally } from "./views";

import { documentStatus } from "./queries";

export interface Snapshot {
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

export async function snapshot(store: DocumentStore): Promise<Snapshot> {
  const [tree, states, changes] = await Promise.all([loadTree(store), store.states(), store.changes()]);
  return {
    tree,
    states: new Map(states.map((state) => [state.id, state])),
    tallies: new Map(),
    contents: new Map(),
    waiting: new Map(),
    changes: new Map(changes.map((change) => [change.id, change])),
  };
}

/** The open page change of a container, with what differs. */
export function pageChange(snap: Snapshot, containerId: string): ChangeMark | null {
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
export function sessionOf(title: string): FolderView["session"] {
  const session = parseSessionTitle(title, null);
  return (
    session && {
      date: session.date,
      startMinute: session.startMinute,
      endDate: session.endDate,
      endMinute: session.endMinute,
      title: session.title,
    }
  );
}

/** Listed documents: not gone from ILIAS without a local file. */
export function shown(tree: DocumentTree, document: DocumentRow): boolean {
  return holdsName(document) && (document.file === "local" || !isGone(tree, document.parentId));
}

export function viewOf({ tree, states, changes }: Snapshot, document: DocumentRow): DocumentView {
  const state = states.get(document.id) ?? null;
  return {
    kind: "document",
    id: document.id,
    title: document.title,
    name: document.name,
    moduleCode: tree.courses.get(document.courseId)?.moduleCode ?? null,
    path: documentPath(tree, document.id),
    status: documentStatus(document, state),
    newVersion: document.file === "local" ? (state?.newVersion ?? null) : null,
    removed: document.removedAt !== null || isGone(tree, document.parentId),
    extension: document.extension,
    size: document.bytes ?? document.size,
    modifiedDate: document.modifiedDate,
    blockTitle: document.blockTitle,
    description: document.description,
    properties: document.properties,
    downloadedAt: document.downloadedAt,
    iliasUrl: iliasUrlOf(tree, document.parentId),
    change: rowChange(changes, document.id, document.description),
  };
}

/** Items still listed in a folder that is still in ILIAS. */
export const listed = (tree: DocumentTree, item: ItemRow) => item.removedAt === null && !isGone(tree, item.parentId);

export function itemView({ tree, changes }: Snapshot, item: ItemRow): ItemView {
  return {
    kind: "item",
    id: item.id,
    type: item.type,
    title: item.title,
    description: item.description,
    properties: item.properties,
    iliasUrl: item.url ?? iliasUrlOf(tree, item.parentId),
    ownLink: item.url !== null,
    blockTitle: item.blockTitle,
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

export function contentOf(snap: Snapshot, containerId: string): number {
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
export function waiting(snap: Snapshot, containerId: string): boolean {
  const known = snap.waiting.get(containerId);
  if (known !== undefined) return known;
  snap.waiting.set(containerId, false);
  const { tree } = snap;
  const row = tree.containers.get(containerId);
  const unread = row !== undefined && neverRead(row) && row.problem === null;
  const result =
    unread || containersIn(tree, containerId).some((child) => !isGone(tree, child.id) && waiting(snap, child.id));
  snap.waiting.set(containerId, result);
  return result;
}

/** Folder fields from its container row; a session without material is never fetched, and counts as read. */
export function folderState(
  snap: Snapshot,
  row: ContainerRow,
): Pick<FolderView, "description" | "empty" | "unreadable" | "pending" | "change"> {
  const unreadable = unreadableRow(row);
  const pending = waiting(snap, row.id);
  return {
    description: row.description,
    empty: !pending && !unreadable && contentOf(snap, row.id) === 0,
    unreadable,
    pending,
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

export function addTally(total: Tally, sub: Tally): void {
  total.documents += sub.documents;
  total.newDocuments += sub.newDocuments;
  total.newVersions += sub.newVersions;
  total.newItems += sub.newItems;
  total.textChanges += sub.textChanges;
}

export function tally(snap: Snapshot, containerId: string): Tally {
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
    if (change?.kind === "new" && sub.newDocuments + sub.newVersions + sub.newItems + sub.textChanges === 0)
      total.newItems++;
    else countChange(total, change, false);
  }
  return total;
}

/** Course roots shown under a top folder, in memberships order. */
