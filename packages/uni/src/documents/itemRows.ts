/**
 * Item rows: what a listing shows besides folders and files (`ItemRow`). They keep ILIAS's own words, so the app can show every
 * object of a page with "In ILIAS öffnen" instead of dropping the ones it doesn't model.
 */
import type { ContainerItem } from "../ilias/items";
import { itemsIn, saveItem, type DocumentTree } from "./tree";
import type { ContainerRow, ItemRow } from "./types";
import type { DocumentStore } from "./store";
import { noteNew, noteText, type ChangeNote } from "./textChanges";

function itemRow(container: ContainerRow, item: ContainerItem, position: number): ItemRow {
  return {
    id: item.id,
    courseId: container.courseId,
    parentId: container.id,
    type: item.type,
    title: item.title,
    description: item.description,
    properties: item.properties,
    url: item.url,
    position,
    blockTitle: item.blockTitle,
    removedAt: null,
  };
}

/**
 * Saves a listed item. Returns true when it is new, came back or moved here: that counts as a change of the container. New
 * text (a forum's unread count, a group's free places) is saved but changes nothing in the revisit schedule; for the student
 * only a new item and an edited description are news (`note`), never a property.
 */
export async function upsertItem(
  store: DocumentStore,
  tree: DocumentTree,
  note: ChangeNote | null,
  container: ContainerRow,
  item: ContainerItem,
  position: number,
): Promise<boolean> {
  const existing = tree.items.get(item.id);
  const row = itemRow(container, item, position);
  if (existing)
    await noteText(note, "description", item.id, container.courseId, existing.description, item.description);
  else await noteNew(note, item.id, container.courseId);
  if (existing && JSON.stringify(existing) === JSON.stringify(row)) return false;
  await saveItem(store, tree, row);
  return !existing || existing.removedAt !== null || existing.parentId !== container.id;
}

/** Marks the container's items an `ok` listing no longer shows as gone; returns whether any was. */
export async function markItemsRemoved(
  store: DocumentStore,
  tree: DocumentTree,
  container: ContainerRow,
  listed: ReadonlySet<string>,
  now: number,
): Promise<boolean> {
  let changed = false;
  for (const row of itemsIn(tree, container.id)) {
    if (listed.has(row.id) || row.removedAt !== null) continue;
    await saveItem(store, tree, { ...row, removedAt: now });
    changed = true;
  }
  return changed;
}
