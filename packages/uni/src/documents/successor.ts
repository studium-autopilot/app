/**
 * Teachers often replace slides by deleting the file and uploading a new one: a new ILIAS id. A new document in the same folder
 * with the same normalised title as one removed there within 14 days is its successor: it takes over the file, the name and the
 * student's state, so the student sees "new version, pages 5–7" instead of a second "Folien (2).pdf".
 */
import { titleKey } from "@studium-autopilot/core";
import { DAY_MS } from "./schedule";
import type { DocumentStore } from "./store";
import { deleteDocument, documentsIn, hasFile, insertDocument, takenNames, type DocumentTree } from "./tree";
import { documentFileName, nameKey, uniqueName, type NamingCatalog } from "./names";
import type { DocumentRow } from "./types";

export const SUCCESSOR_WINDOW_MS = 14 * DAY_MS;

/** The most recently removed document of `containerId` that `row` replaces, if any. */
export function findPredecessor(
  tree: DocumentTree,
  containerId: string,
  row: DocumentRow,
  now: number,
): DocumentRow | null {
  const key = titleKey(row.title);
  let best: DocumentRow | null = null;
  for (const candidate of documentsIn(tree, containerId)) {
    if (candidate.removedAt === null || candidate.type !== row.type) continue;
    if (now - candidate.removedAt > SUCCESSOR_WINDOW_MS || titleKey(candidate.title) !== key) continue;
    if (!best || candidate.removedAt > (best.removedAt ?? 0)) best = candidate;
  }
  return best;
}

/**
 * Inserts `row` in place of `predecessor`. A local file stays where it is and becomes the successor's: the next download compares
 * it with the new upload like any new version. The student's state and page keys move to the new id, then the predecessor's rows
 * are deleted.
 */
export async function adoptPredecessor(
  deps: { store: DocumentStore; tree: DocumentTree; now: number; catalog: NamingCatalog },
  row: DocumentRow,
  predecessor: DocumentRow,
): Promise<void> {
  const taken = takenNames(deps.tree, row.parentId, predecessor.id);
  const moduleCode = deps.tree.courses.get(row.courseId)?.moduleCode ?? null;
  const keepFile = hasFile(predecessor) && !taken.has(nameKey(predecessor.name));
  await insertDocument(deps.store, deps.tree, {
    ...row,
    name: keepFile
      ? predecessor.name
      : uniqueName(documentFileName(moduleCode, row.title, row.extension, row.id, deps.catalog), taken),
    deletedAt: predecessor.deletedAt,
    downloadedAt: keepFile || predecessor.deletedAt !== null ? predecessor.downloadedAt : null,
    replaces: [predecessor.id, ...(predecessor.replaces ?? [])],
    ...(keepFile
      ? {
          file: "local",
          sha256: predecessor.sha256,
          bytes: predecessor.bytes,
          fileModifiedAt: predecessor.fileModifiedAt,
          extension: predecessor.extension,
        }
      : {}),
  });
  const state = await deps.store.state(predecessor.id);
  if (state) {
    const keys = state.seenSha ? await deps.store.pageKeys(predecessor.id, state.seenSha) : null;
    await deps.store.putState({ ...state, id: row.id, updatedAt: deps.now }, state);
    if (keys && state.seenSha) await deps.store.putPageKeys({ documentId: row.id, sha256: state.seenSha, pages: keys });
  }
  await deleteDocument(deps.store, deps.tree, predecessor.id);
}
