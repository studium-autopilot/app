/**
 * Folders that hold each other. A teacher moves "Kapitel" out of "Folien" and "Folien" into it; the app may read "Kapitel" before
 * the folder above both, and then knows both as the other's parent. Such folders have no path: their files vanish from the lists
 * and the search, and no listing reaches them. `upsertContainer` keeps a circle from being stored (`inside`); `settleCircles` opens
 * those an earlier version stored.
 */
import type { RelocateDeps } from "./relocate";
import { containerPath, documentPath, hasFile, saveContainer, setContainer, type DocumentTree } from "./tree";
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
 * Where a folder of the circle was before: the one place from which a downloaded file's path leads to the file. Nothing on disk
 * moved when the circle was stored, so there the rows and the files agree again. Null when no file is found.
 */
async function placeByFiles(deps: RelocateDeps, circle: readonly ContainerRow[]): Promise<ContainerRow | null> {
  const { tree } = deps;
  const [first] = circle;
  if (!first) return null;
  const files = [...tree.documents.values()].filter((row) => hasFile(row) && inside(tree, row.parentId, first.id));
  const parents = [...tree.containers.values()].filter(
    (row) => row.courseId === first.courseId && containerPath(tree, row.id) !== null,
  );
  for (const row of circle) {
    for (const parent of parents) {
      const placed = { ...row, parentId: parent.id };
      setContainer(tree, placed);
      for (const file of files) {
        const path = documentPath(tree, file.id);
        if (path !== null && (await deps.fs.exists(path))) return placed;
      }
    }
    setContainer(tree, row);
  }
  return null;
}

/**
 * Opens every circle: one of its folders goes back to where its files lie, or to the top of the course when none is on the
 * device. Every folder of the course is due then, so the listings of this or the next run put them where ILIAS has them. Before
 * the check for missing files, which would take a file that isn't at its path for one the student deleted.
 */
export async function settleCircles(deps: RelocateDeps & { now: number }): Promise<void> {
  const { store, tree, now } = deps;
  for (const { id } of [...tree.containers.values()]) {
    const circle = chain(tree, id);
    const [row] = circle;
    if (!row || circle.at(-1)?.parentId !== id || !tree.containers.has(row.courseId)) continue;
    await saveContainer(store, tree, (await placeByFiles(deps, circle)) ?? { ...row, parentId: row.courseId });
    for (const one of [...tree.containers.values()])
      if (one.courseId === row.courseId && one.nextVisitAt > now)
        await saveContainer(store, tree, { ...one, nextVisitAt: now });
  }
}
