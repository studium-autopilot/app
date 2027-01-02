/**
 * Keeping the rows true to the disk. A download cut off by a crash leaves its row `downloading` and maybe a temporary file: both
 * are reset. A local file that is missing was deleted by the student in the Files app: it stays deleted until tapped, also in a
 * new version. The one exception is a fresh or restored app container, which the app tells from its device marker: a backup
 * brings the database back but not the downloaded files, which are excluded from backup, so they download again
 * (`recoverAfterRestore`). Nothing is ever marked gone from ILIAS because of the disk. Signing out deletes only what the sync
 * downloaded (`removeDownloads`).
 */
import type { Clock } from "@studium-autopilot/core";
import { DOCUMENTS_DIR, joinPath, tempPathOf, type FileSystem } from "./fileSystem";
import { finishMove } from "./relocate";
import type { DocumentStore } from "./store";
import { isSyncedFile } from "./syncedFile";
import { containerPath, documentPath, hasFile, loadTree, patchDocument, rootPath, type DocumentTree } from "./tree";

export interface LocalFilesDeps {
  fs: FileSystem;
  store: DocumentStore;
  tree: DocumentTree;
  now: number;
}

/** Resets downloads started before `startedBefore`; returns how many. Pass `now` at app launch, when nothing is downloading. */
export async function recoverDownloads(deps: LocalFilesDeps, startedBefore: number): Promise<number> {
  let recovered = 0;
  for (const document of [...deps.tree.documents.values()]) {
    if (document.file !== "downloading" || (document.downloadStartedAt ?? 0) > startedBefore) continue;
    await deps.fs.remove(tempPathOf(document.id));
    await patchDocument(deps.store, deps.tree, document.id, {
      file: hasFile(document) ? "local" : "remote",
      downloadStartedAt: null,
    });
    recovered++;
  }
  return recovered;
}

/** At app launch nothing is downloading yet: resets every download a crash or a killed background task left behind. */
export async function recoverAfterLaunch(store: DocumentStore, fs: FileSystem, clock: Clock): Promise<number> {
  const now = clock.now();
  return recoverDownloads({ fs, store, tree: await loadTree(store), now }, now);
}

/**
 * At app launch, once the files' folder is open: a move that was cut off by a kill is written to its row, so the file opens from
 * where it is before the first sync. Not while the folder can't be read: the move would count as never made.
 */
export async function finishMoveAfterLaunch(store: DocumentStore, fs: FileSystem): Promise<void> {
  await finishMove({ fs, store, tree: await loadTree(store) });
}

/** Local documents split by whether their file is still on disk. */
async function localFiles(deps: Pick<LocalFilesDeps, "fs" | "tree">): Promise<{ onDisk: string[]; missing: string[] }> {
  const onDisk: string[] = [];
  const missing: string[] = [];
  for (const document of deps.tree.documents.values()) {
    if (document.file !== "local") continue;
    const path = documentPath(deps.tree, document.id);
    if (path === null) continue;
    if (await deps.fs.exists(path)) onDisk.push(path);
    else missing.push(document.id);
  }
  return { onDisk, missing };
}

/** The file is gone from disk; `deletedAt` set means the student deleted it, so it waits for a tap. */
async function forgetFile(deps: LocalFilesDeps, id: string, deletedAt: number | null): Promise<void> {
  await patchDocument(deps.store, deps.tree, id, {
    file: "remote",
    sha256: null,
    bytes: null,
    fileModifiedAt: null,
    fileListing: null,
    ...(deletedAt === null ? { downloadedAt: null } : {}),
    deletedAt,
  });
}

/** Missing local files count as deleted by the student; returns how many. */
export async function checkLocalFiles(deps: LocalFilesDeps): Promise<number> {
  const { missing } = await localFiles(deps);
  for (const id of missing) await forgetFile(deps, id, deps.now);
  return missing.length;
}

/**
 * The first launch in a fresh or restored container: missing local files download again. Returns the paths of local files
 * still on disk, so the app can exclude them from backup (installs from before the exclusion).
 */
export async function recoverAfterRestore(
  store: DocumentStore,
  fs: FileSystem,
  clock: Clock,
): Promise<{ redownload: number; onDisk: string[] }> {
  const deps = { fs, store, tree: await loadTree(store), now: clock.now() };
  // A file a killed run moved is not where its row says: looked for there, it would load a second time beside itself.
  await finishMove(deps);
  const { onDisk, missing } = await localFiles(deps);
  for (const id of missing) await forgetFile(deps, id, null);
  return { redownload: missing.length, onDisk };
}

/**
 * Signing out or leaving the demo: deletes the files the sync downloaded, then the folders it made once they are empty. The app's
 * folder in the Files app is also the student's: what they put there stays, so does a downloaded file they edited (its size
 * differs, the rule `download.ts` uses before a new version), and so does every folder that still holds any of it. The rows stay
 * for the caller to clear.
 */
export async function removeDownloads(store: DocumentStore, fs: FileSystem): Promise<void> {
  const tree = await loadTree(store);
  for (const document of tree.documents.values()) {
    const path = document.sha256 !== null ? documentPath(tree, document.id) : null;
    if (path !== null && (await isSyncedFile(fs, path, document))) await fs.remove(path);
  }
  const folders = new Set<string>();
  for (const course of tree.courses.values())
    folders.add(joinPath(DOCUMENTS_DIR, course.topFolder)).add(rootPath(course));
  for (const id of tree.containers.keys()) {
    const path = containerPath(tree, id);
    if (path !== null) folders.add(path);
  }
  // Never `Documents` itself: it belongs to the app container.
  folders.delete(DOCUMENTS_DIR);
  const depth = (path: string) => path.split("/").length;
  for (const path of [...folders].sort((a, b) => depth(b) - depth(a))) await fs.removeEmptyDirectory(path);
}
