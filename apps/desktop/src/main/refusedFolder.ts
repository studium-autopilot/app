/**
 * Chromium makes the folder `--user-data-dir` names, missing parents included, before the main script runs, so a refused start
 * (`launch.ts`) would leave it behind, empty. This removes what that start made: the folder, then its parents up the path, each
 * only while it is an empty folder (no link or junction) made since `since`. A folder that was there before, or holds anything,
 * stays, and so does everything above it.
 */
import { lstatSync, rmdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

export function removeCreatedFolders(path: string, since: number): number {
  let removed = 0;
  for (let folder = resolve(path); dirname(folder) !== folder; folder = dirname(folder)) {
    const info = lstatSync(folder, { throwIfNoEntry: false });
    if (!info?.isDirectory() || info.birthtimeMs < since) break;
    try {
      // Never recursive: a folder with anything in it refuses.
      rmdirSync(folder);
    } catch {
      break;
    }
    removed++;
  }
  return removed;
}
