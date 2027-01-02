/**
 * Folders that hold each other. A teacher moves "Kapitel" out of "Folien" and "Folien" into it; the app may read "Kapitel" before
 * the folder above both, and then knows both as the other's parent. Such folders have no path: their files vanish from the lists
 * and the search, and no listing reaches them. `upsertContainer` keeps a circle from being stored (`inside`); `settleCircles` opens
 * those an earlier version stored.
 */
import { nameKey, uniqueName } from "./names";
import type { RelocateDeps } from "./relocate";
import { isSyncedFile } from "./syncedFile";
import {
  containerPath,
  documentPath,
  hasFile,
  saveContainer,
  setContainer,
  takenNames,
  type DocumentTree,
} from "./tree";
import type { ContainerRow } from "./types";

/** The container and those above it, up to its root or, in a circle, once round. */
function chain(tree: DocumentTree, id: string): ContainerRow[] {
  const rows = new Set<ContainerRow>();
  for (let row = tree.containers.get(id); row && !rows.has(row); row = tree.containers.get(row.parentId ?? ""))
    rows.add(row);
  return [...rows];
}

/** Whether `id` is `above` or lies somewhere in it. */
export const inside = (tree: DocumentTree, id: string, above: string): boolean =>
  chain(tree, id).some((row) => row.id === above);

/**
 * Where a folder of the circle was before: the place from which a document's path leads to its file. Nothing on disk moved when
 * the circle was stored, so there the rows and the files agree again. Its name comes from the disk, as the row got the one for its
 * new place; never one of another folder, whose files would pass for these. The sync's own file decides; one the student changed
 * since only when no other tells. Null when none is found.
 */
async function placeByFiles(deps: RelocateDeps, circle: readonly ContainerRow[]): Promise<ContainerRow | null> {
  const { fs, tree } = deps;
  const [first] = circle;
  if (!first) return null;
  const files = [...tree.documents.values()].filter((row) => hasFile(row) && inside(tree, row.parentId, first.id));
  const parents = [...tree.containers.values()].flatMap((row) => {
    const path = row.courseId === first.courseId ? containerPath(tree, row.id) : null;
    return path === null ? [] : [{ id: row.id, path }];
  });
  let changed: ContainerRow | null = null;
  for (const parent of files.length ? parents : []) {
    const folders = ((await fs.list(parent.path)) ?? []).filter((entry) => entry.directory);
    for (const row of circle) {
      const taken = takenNames(tree, parent.id, row.id);
      for (const { name } of folders.filter((entry) => !taken.has(nameKey(entry.name)))) {
        const placed = { ...row, parentId: parent.id, name };
        setContainer(tree, placed);
        for (const file of files) {
          const path = documentPath(tree, file.id);
          if (path === null || !(await fs.exists(path))) continue;
          if (await isSyncedFile(fs, path, file)) return placed;
          changed ??= placed;
        }
      }
      setContainer(tree, row);
    }
  }
  return changed;
}

/**
 * Opens every circle: one of its folders goes back to where its files lie, or to the top of the course when none is on the
 * device. Every folder of the course is due then, so the listings of this or the next run put them where ILIAS has them.
 */
export async function settleCircles(deps: RelocateDeps & { now: number }): Promise<void> {
  const { store, tree, now } = deps;
  for (const { id } of [...tree.containers.values()]) {
    const circle = chain(tree, id);
    const [row] = circle;
    if (!row || circle.at(-1)?.parentId !== id || !tree.containers.has(row.courseId)) continue;
    const top = { ...row, parentId: row.courseId, name: uniqueName(row.name, takenNames(tree, row.courseId, row.id)) };
    await saveContainer(store, tree, (await placeByFiles(deps, circle)) ?? top);
    for (const one of [...tree.containers.values()])
      if (one.courseId === row.courseId && one.nextVisitAt > now)
        await saveContainer(store, tree, { ...one, nextVisitAt: now });
  }
}
