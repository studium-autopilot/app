/**
 * Whether a file on disk is still the one the sync wrote. Anything else belongs to the student: annotated in Preview, Markup,
 * GoodNotes or PDF Expert, replaced, or changed on a Mac. The sync never overwrites or deletes it.
 */
import type { FileSystem } from "./fileSystem";
import type { DocumentRow } from "./types";

/**
 * Same size and modification time: the sync's file, without reading it. A changed size: the student's. The same size with another
 * time (an edit that kept the size, or an app or iCloud that only touched the file), and rows from before the time was recorded:
 * the content decides.
 */
export async function isSyncedFile(
  fs: FileSystem,
  path: string,
  row: Pick<DocumentRow, "bytes" | "sha256" | "fileModifiedAt">,
): Promise<boolean> {
  const size = await fs.size(path);
  if (size === null || row.sha256 === null || size !== row.bytes) return false;
  if (row.fileModifiedAt !== null && (await fs.modifiedAt(path)) === row.fileModifiedAt) return true;
  return (await fs.hashFile(path)) === row.sha256;
}

/**
 * Whether the file at `path` already is this content (size, then hash): left by a crash right after the move, or put there by
 * another device that shares the folder through iCloud Drive.
 */
export async function holdsContent(fs: FileSystem, path: string, bytes: number, sha256: string): Promise<boolean> {
  return (await fs.size(path)) === bytes && (await fs.hashFile(path)) === sha256;
}

/** Whether two files hold the same bytes (size, then hash): deleting one of them loses nothing. */
export async function sameContent(fs: FileSystem, a: string, b: string): Promise<boolean> {
  const size = await fs.size(a);
  return size !== null && size === (await fs.size(b)) && (await fs.hashFile(a)) === (await fs.hashFile(b));
}
