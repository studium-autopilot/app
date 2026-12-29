/** Where a downloaded file goes (`download.ts`), without touching anything of the student's. */
import type { DownloadDeps } from "./download";
import { joinPath, parentPath } from "./fileSystem";
import { documentFileName, extensionOf, nameKey, newVersionName, uniqueName } from "./names";
import { freeName } from "./relocate";
import { holdsContent, isSyncedFile } from "./syncedFile";
import { documentPath, takenNames } from "./tree";
import type { DocumentRow } from "./types";

/**
 * Where the new file goes: its name follows the download's extension, and nothing the student owns is overwritten. `held`: a file
 * the sync takes over holds these bytes already, so it stays as it is and keeps its modification time for other apps, and gets
 * only the platform's handling of a download (`adopt`).
 */
export async function targetFor(
  deps: DownloadDeps,
  current: DocumentRow,
  download: { sha: string; bytes: number },
  extension: string | null,
  hadFile: boolean,
) {
  const path = documentPath(deps.tree, current.id);
  if (path === null) throw new Error("download: broken folder chain");
  const dir = parentPath(path);
  const taken = takenNames(deps.tree, current.parentId, current.id);
  let name = current.name;
  if (extension && extensionOf(name) !== extension) {
    const moduleCode = deps.tree.courses.get(current.courseId)?.moduleCode ?? null;
    name = uniqueName(documentFileName(moduleCode, current.title, extension, current.id, deps.catalog), taken);
  }
  let replaced: string | null = null;
  let held = false;
  if (hadFile && (await deps.fs.exists(path))) {
    // Already the new version: another device sharing the iCloud Drive folder replaced it first. Then it stays as that device
    // wrote it, unless the name changes with the extension.
    const synced = await isSyncedFile(deps.fs, path, current);
    const ours = synced || (await holdsContent(deps.fs, path, download.bytes, download.sha));
    if (ours && !synced && name === current.name) held = true;
    if (!ours) {
      // Changed in another app (annotations): the student's file stays where it is and leaves the sync's care; the new version
      // goes next to it.
      name = await freeName(deps.fs, dir, newVersionName(name), new Set([...taken, nameKey(current.name)]));
    } else if (name !== current.name) {
      replaced = path;
    }
  }
  const target = joinPath(dir, name);
  if ((target !== path || !hadFile) && (await deps.fs.exists(target))) {
    // Something is there already. Without a previous file it may be this very download: left by a crash right after the move,
    // or put there by another device. Or the student changed it, and this download is the new version an earlier database put
    // beside it (a reinstall, or another device on the same folder): that file is taken over, never a second copy made.
    const ours = !hadFile && (await holdsContent(deps.fs, target, download.bytes, download.sha));
    const beside = newVersionName(name);
    const besideOurs =
      !ours &&
      !hadFile &&
      !taken.has(nameKey(beside)) &&
      (await holdsContent(deps.fs, joinPath(dir, beside), download.bytes, download.sha));
    if (besideOurs) name = beside;
    else if (!ours) name = await freeName(deps.fs, dir, name, new Set([...taken, nameKey(name)]));
    held = ours || besideOurs;
  }
  return { name, dir, replaced, held };
}
