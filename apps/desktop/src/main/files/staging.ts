/**
 * The staging file of a move across drives (`documents.ts`): a copy that grows next to its target in the student's folder, under
 * a name of the app's own (`.<name>.<12 hex>.moving`) with Windows' hidden attribute, so Explorer and the student don't see half a
 * file. It loses the attribute right before the rename that puts it in place. One left behind by a crash is removed at the next
 * start (`removeStaleStaging`); nothing else in the folder matches its pattern.
 */
import { randomBytes } from "node:crypto";
import { execFile } from "node:child_process";
import { readdir, rm, stat } from "node:fs/promises";
import { join } from "node:path";

const STAGING = /^\..+\.[0-9a-f]{12}\.moving$/;

export const stagingName = (target: string): string => `.${target}.${randomBytes(6).toString("hex")}.moving`;
export const isStagingName = (name: string): boolean => STAGING.test(name);

/**
 * Sets or clears Windows' hidden attribute. Node has no call for it, so this runs `attrib.exe` from System32 (never one found on
 * the PATH), with the path as one argument and no shell. Best effort: attrib answers 0 even for a file it couldn't change, and a
 * file left visible is only seen, not harmed. Elsewhere a leading dot hides a file already.
 */
export async function setHidden(full: string, hidden: boolean): Promise<void> {
  if (process.platform !== "win32") return;
  const attrib = join(process.env.SystemRoot ?? "C:\\Windows", "System32", "attrib.exe");
  await new Promise<void>((resolve) =>
    execFile(attrib, [hidden ? "+h" : "-h", full], { windowsHide: true }, () => resolve()),
  );
}

/**
 * Removes staging files older than `before` (the app's start, so no move of this run is touched) anywhere in the student's folder.
 * Follows no junction or link, and touches only files of the staging pattern; a student's ".Folien.moving" stays.
 */
export async function removeStaleStaging(folder: string, before: number): Promise<number> {
  const entries = await readdir(folder, { withFileTypes: true }).catch(() => []);
  let removed = 0;
  for (const entry of entries) {
    const full = join(folder, entry.name);
    if (entry.isDirectory()) removed += await removeStaleStaging(full, before);
    else if (entry.isFile() && isStagingName(entry.name)) {
      const info = await stat(full).catch(() => null);
      if (info && info.mtimeMs < before)
        removed += await rm(full, { force: true }).then(
          () => 1,
          () => 0,
        );
    }
  }
  return removed;
}
