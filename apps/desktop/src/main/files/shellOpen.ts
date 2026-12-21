/**
 * Opening a document as a double click in Explorer would, and showing files selected in Explorer (the desktop's share sheet). The
 * renderer passes the `file://` URIs it made from the student's folder or the Postfach's attachment folder (`profile.ts`, in
 * Windows' temporary folder); one that leads anywhere else, or isn't a plain file, is refused, so this can't open a path elsewhere on the disk. Whoever uploads to ILIAS picks the file's name and content, so only
 * document types that can't run anything are opened (`OPENS`); every other file is shown selected in Explorer, where the student
 * decides.
 */
import { realpath, stat } from "node:fs/promises";
import { basename, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { PathRefused, checkSegment, escapes, insideReal } from "./confine";

export interface Shell {
  openPath(path: string): Promise<string>;
  showItemInFolder(path: string): void;
}

/** What opening needs besides the shell: whether a file carries the Mark-of-the-Web (`internetMark.ts`). */
export interface Opener {
  shell: Shell;
  isFromInternet(full: string): Promise<boolean>;
}

/**
 * The types opened with Windows' program for them: PDF, Office files that can't hold macros, plain text, pictures, audio and video,
 * zip (Explorer's own folder view). Not here, so shown in Explorer: anything Windows would run, and also Office with macros (the old
 * `.doc`/`.xls`/`.ppt` can hold them as `.docm` can), the slide show `.ppsx` (PowerPoint starts it straight into the show), RTF,
 * HTML, SVG, Markdown (its default program may be an editor that follows what a file links to) and every type nobody listed.
 */
const OPENS = new Set([
  "pdf",
  "docx",
  "xlsx",
  "pptx",
  "txt",
  "csv",
  "png",
  "jpg",
  "jpeg",
  "gif",
  "bmp",
  "webp",
  "tif",
  "tiff",
  "heic",
  "mp3",
  "m4a",
  "wav",
  "mp4",
  "m4v",
  "mov",
  "zip",
]);

/**
 * Office opens these (`.csv` too, which Excel opens by default) in Protected View only when they carry the Mark-of-the-Web: without it, remote templates and external links
 * reach the network (a `\\host` link hands over the Windows login's NTLM hash). Explorer passes a zip's mark on
 * to what is unpacked from it, so a zip without one would hand out unmarked Office files. One without it (a volume that keeps no
 * streams, a file the student unblocked or saved again) is shown in Explorer instead.
 */
const NEEDS_MARK = new Set(["docx", "xlsx", "pptx", "csv", "zip"]);

const extensionOf = (file: string): string | null => {
  const dot = basename(file).lastIndexOf(".");
  return dot > 0
    ? basename(file)
        .slice(dot + 1)
        .toLowerCase()
    : null;
};

async function opens(opener: Opener, file: string): Promise<boolean> {
  const extension = extensionOf(file);
  if (extension === null || !OPENS.has(extension)) return false;
  return !NEEDS_MARK.has(extension) || (await opener.isFromInternet(file));
}

/** The folders files open from: the student's folder and the attachment folder. */
export type OpenFolders = readonly string[];

/** The path of a `file://` URI: a local one (`file:///C:/…`), or a share's (`file://server/share/…`) for a folder on a share. */
function pathOf(uri: unknown): string {
  if (typeof uri !== "string" || !uri.startsWith("file://")) throw new PathRefused();
  try {
    return fileURLToPath(uri);
  } catch {
    throw new PathRefused();
  }
}

/**
 * The file a URI names, with links and junctions resolved, when it is inside one of the folders: every segment below the folder is
 * one an app path may hold (no colon of an alternate data stream, no device name, no trailing dot or space that Windows drops), so
 * the type read from its name is the type Windows opens it as. Null when no file is there.
 */
async function fileIn(folders: OpenFolders, uri: unknown): Promise<string | null> {
  const named = pathOf(uri);
  const folder = folders.find((candidate) => {
    const inside = relative(candidate, named);
    return inside !== "" && !escapes(inside);
  });
  if (folder === undefined) throw new PathRefused();
  relative(folder, named).split(sep).forEach(checkSegment);
  if (!(await insideReal(folder, named))) throw new PathRefused();
  const full = await realpath(named).catch(() => null);
  if (full === null) return null;
  const info = await stat(full).catch(() => null);
  return info?.isFile() ? full : null;
}

export async function openDocument(folders: OpenFolders, opener: Opener, uri: string): Promise<"opened" | "missing"> {
  const { shell } = opener;
  const full = await fileIn(folders, uri);
  if (full === null) return "missing";
  if (!(await opens(opener, full))) {
    shell.showItemInFolder(full);
    return "opened";
  }
  const failure = await shell.openPath(full);
  // No program for the file type: show it in Explorer, where the student can pick one.
  if (failure) shell.showItemInFolder(full);
  return "opened";
}

export async function revealDocuments(folders: OpenFolders, shell: Shell, uris: readonly string[]): Promise<number> {
  const files = (await Promise.all(uris.map((uri) => fileIn(folders, uri)))).filter(
    (file): file is string => file !== null,
  );
  const first = files[0];
  if (first) shell.showItemInFolder(first);
  return files.length;
}
