/**
 * The app's file system in the main process: real files in the student's folder (`Documents\Studium Autopilot`), where Explorer,
 * other programs and the student see and change them, and downloads in flight in the app's temporary folder. The document sync
 * above (packages/uni) decides what to write; this keeps what it writes inside the app's folders (`confine.ts`) and reports the
 * true size, time and hash of each file, which is how the sync notices a file the student changed and never overwrites it.
 * The Postfach's opened attachments are written as `tmp/postfach/…` into their own folder (`profile.ts`) and get the
 * Mark-of-the-Web as they are written, before the renderer can ask to open them; they never go into the student's folder.
 * `writeBytes` is the only way a file gets there (no writer, no move), so no file there is without the mark, whatever the
 * renderer asks.
 */
import { createHash } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import {
  lstat,
  mkdir,
  open,
  readFile,
  readdir,
  rename,
  rm,
  rmdir,
  stat,
  writeFile,
  type FileHandle,
} from "node:fs/promises";
import { basename, dirname, join, relative } from "node:path";
import { pipeline } from "node:stream/promises";
import type { DesktopFiles } from "@studium-autopilot/bridge";
import { PathRefused, belowRoot, confine, escapes, insideReal, rootOf, type Roots } from "./confine";
import { isFromInternet, markFromInternet } from "./internetMark";
import { setHidden, stagingName } from "./staging";

export type MainFiles = Omit<DesktopFiles, "open" | "reveal">;

const missing = (error: unknown) => (error as NodeJS.ErrnoException | null)?.code === "ENOENT";

async function statOrNull(full: string) {
  try {
    return await stat(full);
  } catch (error) {
    if (missing(error)) return null;
    throw error;
  }
}

/** The calls of a move that depend on the volume and on Windows; a test hands in ones that fail as across drives or record. */
export interface MoveIo {
  rename(from: string, to: string): Promise<void>;
  markFromInternet(full: string): Promise<boolean>;
  isFromInternet(full: string): Promise<boolean>;
  setHidden(full: string, hidden: boolean): Promise<void>;
}

export const DISK_IO: MoveIo = { rename, markFromInternet, isFromInternet, setHidden };

/** An empty file under the staging name, hidden before any byte is in it, then filled ("r+": Windows won't recreate a hidden file). */
async function stageCopy(io: MoveIo, source: string, staged: string): Promise<void> {
  await (await open(staged, "wx")).close();
  await io.setHidden(staged, true);
  await pipeline(createReadStream(source), createWriteStream(staged, { flags: "r+" }));
}

/**
 * A move into place. A download gets the Mark-of-the-Web before it is in the student's folder, so it never shows there without
 * it; a rename keeps the mark. Downloads wait in the app-data folder (on C:), and the student's Documents may be on another drive,
 * where a rename fails with EXDEV: then the file is copied next to its target as a hidden staging file (`staging.ts`), marked,
 * made visible and renamed there in one step, so the folder never shows half a file, and the download is deleted.
 */
async function moveInto(io: MoveIo, source: string, target: string, download: boolean): Promise<void> {
  if (download) await io.markFromInternet(source);
  try {
    await io.rename(source, target);
    return;
  } catch (error) {
    if ((error as NodeJS.ErrnoException | null)?.code !== "EXDEV") throw error;
  }
  const staged = join(dirname(target), stagingName(basename(target)));
  try {
    await stageCopy(io, source, staged);
    if (download) await io.markFromInternet(staged);
    await io.setHidden(staged, false);
    await io.rename(staged, target);
  } catch (error) {
    await rm(staged, { force: true });
    throw error;
  }
  await rm(source, { force: true });
}

/** At most this many writers open at once: each holds a file handle in the main process until the renderer closes it. */
export const MAX_WRITERS = 64;

/**
 * An attachment into its folder with the mark before it has its name: written under a hidden staging name next to it, marked,
 * made visible and renamed into place, so no program finds it there without the mark, not even for a moment.
 */
async function writeMarked(io: MoveIo, full: string, bytes: Uint8Array): Promise<void> {
  const staged = join(dirname(full), stagingName(basename(full)));
  try {
    await (await open(staged, "wx")).close();
    await io.setHidden(staged, true);
    await writeFile(staged, bytes, { flag: "r+" });
    await io.markFromInternet(staged);
    await io.setHidden(staged, false);
    await io.rename(staged, full);
  } catch (error) {
    await rm(staged, { force: true });
    throw error;
  }
}

/** `readPdf` gets the checked path on disk (`pdfText.ts`); without it no PDF has text (tests). */
export function createMainFiles(
  roots: Roots,
  io: MoveIo = DISK_IO,
  readPdf: (full: string) => Promise<string[] | null> = async () => null,
): MainFiles {
  /** The path on disk, checked against junctions too. */
  const at = async (path: string): Promise<string> => {
    const full = confine(roots, path);
    const root = rootOf(path);
    // Windows' temporary folder, where the attachments are, may be emptied while the app runs (Storage Sense, Disk Cleanup).
    if (root === "attachments") await mkdir(roots.attachments, { recursive: true });
    if (!(await insideReal(roots[root], full))) throw new PathRefused();
    return full;
  };
  /** The path on disk of something a call changes: never a root folder itself (`Documents`, `tmp`, `tmp/postfach`). */
  const below = async (path: string): Promise<string> => {
    if (!belowRoot(path)) throw new PathRefused();
    return at(path);
  };
  /** Under the attachment folder, which files open from: by the path on disk, so Windows' case-blind names count too. */
  const attachments = roots.attachments;
  const inAttachments = (full: string) => {
    const inside = relative(attachments, full);
    return !escapes(inside);
  };
  const writers = new Map<number, FileHandle>();
  let nextWriter = 1;

  return {
    exists: async (path) => (await statOrNull(await at(path))) !== null,
    async list(path) {
      const full = await at(path);
      const entries = await readdir(full, { withFileTypes: true }).catch((error: unknown) => {
        if (missing(error) || (error as NodeJS.ErrnoException).code === "ENOTDIR") return null;
        throw error;
      });
      if (!entries) return null;
      return entries
        .filter((entry) => !entry.name.startsWith("."))
        .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
        .map((entry) => ({ name: entry.name, directory: entry.isDirectory() }));
    },
    async mkdir(path) {
      await mkdir(await at(path), { recursive: true });
    },
    async move(from, to) {
      const [fromRoot, toRoot] = [rootOf(from), rootOf(to)];
      // Nothing leaves the student's folder: a folder moved into `tmp/` could be deleted whole or come back without the mark.
      if (fromRoot === "documents" && toRoot !== "documents") throw new PathRefused();
      const source = await below(from);
      const target = await below(to);
      if (inAttachments(target)) throw new PathRefused();
      // From outside the student's folder only a file: the mark is given to that one file, so a folder would bring its files without.
      if (fromRoot !== "documents" && !(await lstat(source)).isFile()) throw new PathRefused();
      await mkdir(dirname(target), { recursive: true });
      await moveInto(io, source, target, fromRoot !== "documents" && toRoot === "documents");
    },
    // A download the sync keeps in place gets the mark its move would have given it. Writing the stream changes the file's time,
    // so a file marked already keeps both; a missing file stays missing (the stream alone would make an empty one).
    async adopt(path) {
      if (rootOf(path) !== "documents") throw new PathRefused();
      const full = await at(path);
      if (!(await statOrNull(full))?.isFile()) return;
      if (!(await io.isFromInternet(full))) await io.markFromInternet(full);
    },
    async remove(path) {
      const full = await below(path);
      const info = await statOrNull(full);
      if (info?.isFile()) await rm(full, { force: true });
    },
    size: async (path) => {
      const info = await statOrNull(await at(path));
      return info?.isFile() ? info.size : null;
    },
    modifiedAt: async (path) => {
      const info = await statOrNull(await at(path));
      return info?.isFile() ? Math.floor(info.mtimeMs) : null;
    },
    async hashFile(path) {
      const full = await at(path);
      const hash = createHash("sha256");
      for await (const chunk of createReadStream(full)) hash.update(chunk as Buffer);
      return hash.digest("hex");
    },
    async removeEmptyDirectory(path) {
      const full = await below(path);
      const entries = await readdir(full).catch(() => null);
      if (entries?.length === 0) await rmdir(full);
    },
    async stat(path) {
      const info = await statOrNull(await at(path));
      return info?.isFile() ? { size: info.size, modifiedAt: Math.floor(info.mtimeMs) } : null;
    },
    readBytes: async (path) => new Uint8Array(await readFile(await at(path))),
    async writeBytes(path, bytes) {
      if (rootOf(path) === "documents") throw new PathRefused();
      const full = await below(path);
      await mkdir(dirname(full), { recursive: true });
      if (inAttachments(full)) await writeMarked(io, full, bytes);
      else await writeFile(full, bytes);
    },
    // No iCloud here: a file is on the disk or it isn't.
    ensureLocal: async (path) => ((await statOrNull(await at(path))) ? "local" : "missing"),
    pageTexts: async (path) => readPdf(await at(path)),
    async removeTree(path) {
      if (rootOf(path) === "documents" || !path.startsWith("tmp/")) throw new PathRefused();
      if (belowRoot(path)) return void (await rm(await at(path), { recursive: true, force: true }));
      // The attachment folder itself (the sign-out's clearing): its contents go, the folder stays, as no root is ever removed.
      const folder = await at(path);
      for (const name of await readdir(folder)) await rm(join(folder, name), { recursive: true, force: true });
    },
    async openWriter(path) {
      if (rootOf(path) !== "tmp") throw new PathRefused();
      const full = await below(path);
      if (inAttachments(full)) throw new PathRefused();
      if (writers.size >= MAX_WRITERS) throw new Error("too many open writers");
      await mkdir(dirname(full), { recursive: true });
      const handle = await open(full, "w");
      const id = nextWriter++;
      writers.set(id, handle);
      return id;
    },
    async writeChunk(writer, bytes) {
      const handle = writers.get(writer);
      if (!handle) throw new Error("no such writer");
      await handle.write(bytes);
    },
    async closeWriter(writer) {
      const handle = writers.get(writer);
      writers.delete(writer);
      await handle?.close();
    },
  };
}
