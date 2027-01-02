/**
 * Moving the student's folder somewhere else without losing a file: `copyTree` brings a checked copy of everything to the new place and
 * leaves the old one as it is; `clearTree` then deletes each old file once the same bytes are at the new place. Both can be cut off at
 * any moment and run again: a file that is there already with the same bytes is skipped. Nothing at the new place is ever replaced: a
 * different file of the same name there stays, and the one that comes gets "(2)". Links and junctions aren't followed and stay behind.
 */
import { createHash } from "node:crypto";
import { createReadStream, type Dirent } from "node:fs";
import { chmod, copyFile, lstat, mkdir, open, readdir, rename, rm, rmdir, stat, statfs } from "node:fs/promises";
import { basename, dirname, extname, join } from "node:path";
import { isStagingName, stagingName } from "./staging";

/** The calls that depend on the volume and on Windows; a test hands in ones that fail or stop midway. */
export interface CopyIo {
  /** Windows' own copy, which keeps the times, the attributes and the Mark-of-the-Web. */
  copyFile(from: string, to: string): Promise<void>;
  freeBytes(folder: string): Promise<number>;
  sameBytes(a: string, b: string): Promise<boolean>;
}

const sameBytes = async (a: string, b: string): Promise<boolean> =>
  (await stat(a)).size === (await stat(b)).size && (await hashOf(a)) === (await hashOf(b));

export const COPY_IO: CopyIo = {
  copyFile,
  sameBytes,
  async freeBytes(folder) {
    const { bavail, bsize } = await statfs(folder);
    return bavail * bsize;
  },
};

export class NoRoom extends Error {
  override name = "NoRoom";
}

/** Windows has a file only in the cloud (OneDrive's "Speicherplatz freigeben") and couldn't fetch it. */
export class InCloud extends Error {
  override name = "InCloud";
}

const codeOf = (error: unknown) => (error as NodeJS.ErrnoException | null)?.code;

async function statOrNull(full: string) {
  try {
    return await lstat(full);
  } catch (error) {
    if (codeOf(error) === "ENOENT") return null;
    throw error;
  }
}

async function hashOf(full: string): Promise<string> {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(full)) hash.update(chunk as Buffer);
  return hash.digest("hex");
}

/** What tells an edited file from the one that was there: compared right before one is deleted. */
const stampOf = async (full: string): Promise<string> => {
  const { size, mtimeNs } = await stat(full, { bigint: true });
  return `${size} ${mtimeNs}`;
};

/** `mtimeMs`: the time the file must have, to the whole millisecond below it, by which the app knows its own files (a `Date` rounds up). */
async function writeThrough(full: string, mtimeMs?: number): Promise<void> {
  const handle = await open(full, "r+");
  try {
    if (mtimeMs !== undefined && Math.floor((await handle.stat()).mtimeMs) !== Math.floor(mtimeMs)) {
      const time = new Date(Math.floor(mtimeMs));
      await handle.utimes(time, time);
    }
    await handle.sync();
  } finally {
    await handle.close();
  }
}

/** "Folien.pdf" → "Folien (2).pdf"; the first try is the name itself. */
function numbered(name: string, n: number): string {
  if (n === 1) return name;
  const extension = extname(name);
  return `${basename(name, extension)} (${n})${extension}`;
}

/**
 * A copy under a staging name, compared with its source and written through to the disk, then renamed: never half a file. Written through once
 * more under its name, or a power cut could take the name back after the source was deleted on another drive.
 */
async function copyChecked(io: CopyIo, source: string, target: string): Promise<void> {
  // A short name of its own: the file's may already be as long as Windows allows.
  const staged = join(dirname(target), stagingName("umzug"));
  try {
    const { mtimeMs, mode } = await stat(source);
    await io.copyFile(source, staged);
    // A read-only file's copy is read-only too, and couldn't be written through.
    await chmod(staged, 0o600);
    await writeThrough(staged, mtimeMs);
    if (!(await io.sameBytes(source, staged))) throw new Error("the copy differs from its source");
    await rename(staged, target);
    await writeThrough(target);
    await chmod(target, mode);
  } catch (error) {
    await rm(staged, { force: true });
    throw error;
  }
}

/** Sees to it that `source`'s bytes are in `folder` under its name or the next free one; the path of a new copy, null when they were there. */
async function place(io: CopyIo, source: string, folder: string): Promise<string | null> {
  for (let n = 1; ; n++) {
    const target = join(folder, numbered(basename(source), n));
    const there = await statOrNull(target);
    if (!there) {
      await copyChecked(io, source, target);
      return target;
    }
    if (there.isFile() && (await io.sameBytes(source, target))) return null;
  }
}

/** Such a file takes no room on the disk, and Node has no name for Windows' error. A tiny file takes none either: then the error decides. */
const isInCloud = async (source: string, error: unknown): Promise<boolean> => {
  const info = codeOf(error) === "UNKNOWN" ? await statOrNull(source).catch(() => null) : null;
  return info !== null && info.size > 0 && info.blocks === 0;
};

/** The entries a move takes along: files and folders, without the app's own staging files, links and junctions. */
const moved = (entries: readonly Dirent[]) =>
  entries.filter((entry) => entry.isDirectory() || (entry.isFile() && !isStagingName(entry.name)));

/** The bytes of `from` that aren't in `to` yet, by name and size: a move that goes on needs room only for the rest. */
async function bytesToCopy(from: string, to: string): Promise<number> {
  let bytes = 0;
  for (const entry of moved(await readdir(from, { withFileTypes: true }))) {
    const [source, target] = [join(from, entry.name), join(to, entry.name)];
    if (entry.isDirectory()) bytes += await bytesToCopy(source, target);
    else {
      const { size } = await stat(source);
      if ((await statOrNull(target))?.size !== size) bytes += size;
    }
  }
  return bytes;
}

/** Whether both paths lead to one folder, also through another drive letter or a share: a file made in one shows in the other. */
export async function isSameFolder(a: string, b: string): Promise<boolean> {
  const name = stagingName("umzug");
  await (await open(join(b, name), "wx")).close();
  try {
    return (await statOrNull(join(a, name))) !== null;
  } finally {
    await rm(join(b, name), { force: true });
  }
}

/**
 * Brings a copy of everything in `from` to `to`, which exists and is another folder. When it fails, what this call made there is deleted
 * again, unless the student edited it meanwhile, and the error thrown (`NoRoom` when the disk is too small, `InCloud`): `from` was not touched.
 */
export async function copyTree(io: CopyIo, from: string, to: string): Promise<void> {
  if ((await bytesToCopy(from, to)) > (await io.freeBytes(to))) throw new NoRoom();
  const files = new Map<string, string>();
  const folders: string[] = [];
  const copy = async (source: string, target: string): Promise<void> => {
    for (const entry of moved(await readdir(source, { withFileTypes: true }))) {
      const full = join(source, entry.name);
      if (entry.isDirectory()) {
        const folder = join(target, entry.name);
        if (await mkdir(folder, { recursive: true })) folders.push(folder);
        await copy(full, folder);
      } else {
        const made = await place(io, full, target).catch(async (error: unknown) => {
          throw (await isInCloud(full, error)) ? new InCloud() : error;
        });
        if (made) files.set(made, await stampOf(made));
      }
    }
  };
  try {
    await copy(from, to);
  } catch (error) {
    for (const [file, stamp] of files)
      await stampOf(file)
        .then(
          (now) => (now === stamp ? rm(file, { force: true }) : undefined),
          () => undefined,
        )
        .catch(() => undefined);
    for (const folder of folders.reverse()) await rmdir(folder).catch(() => undefined);
    throw codeOf(error) === "ENOSPC" ? new NoRoom() : error;
  }
}

/**
 * Deletes each file of `from` whose bytes are in `to`, another folder, copying first what came or changed since `copyTree`, and then the
 * empty folders. A file edited while it was compared stays.
 * False while something is left (a file open in another program): the next start tries again.
 */
export async function clearTree(io: CopyIo, from: string, to: string): Promise<boolean> {
  let entries: Dirent[];
  try {
    entries = await readdir(from, { withFileTypes: true });
  } catch (error) {
    return codeOf(error) === "ENOENT";
  }
  let done = true;
  for (const entry of entries) {
    const full = join(from, entry.name);
    try {
      if (entry.isDirectory()) {
        await mkdir(join(to, entry.name), { recursive: true });
        if (!(await clearTree(io, full, join(to, entry.name)))) done = false;
      } else if (entry.isFile()) {
        const stamp = await stampOf(full);
        if (!isStagingName(entry.name)) await place(io, full, to);
        if ((await stampOf(full)) === stamp) await rm(full, { force: true });
        else done = false;
      }
    } catch {
      done = false;
    }
  }
  // Fails while something is in it: a file that couldn't go, or a link of the student's, which stays and is no reason to come back.
  await rmdir(from).catch(() => undefined);
  return done;
}
