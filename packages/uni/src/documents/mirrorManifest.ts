/**
 * What the mirror copies to the student's own server (the app's) and the manifest that names it: every downloaded
 * ILIAS file up to the automatic download limit, videos left out, under the name the sync gave it, with its bytes as they are on
 * disk. The manifest is deterministic (fixed key order, files sorted by path), so an unchanged tree gives the same bytes and the
 * app sends nothing. It is metadata for the MCP server there: bytes are only ever read from `blobs/<sha256>`.
 */
import type { IsoDate, ModuleCode } from "@studium-autopilot/core";
import { AUTO_DOWNLOAD_MAX_BYTES } from "./download";
import { DOCUMENTS_DIR } from "./fileSystem";
import { onTree, type Placing } from "./placing";
import { iliasUrlOf } from "./queries";
import type { DocumentStore } from "./store";
import { documentPath, isGone, loadTree, type DocumentTree } from "./tree";
import type { DocumentRow, DocumentStateRow, PageRange } from "./types";

/** The manifest's own version: a server reading another refuses it. */
export const MIRROR_FORMAT = 1;

/** The largest file the mirror copies: the automatic download limit, so a file a tap fetched beyond it stays on the device. */
export const MIRROR_MAX_BYTES = AUTO_DOWNLOAD_MAX_BYTES;

/** Lecture recordings are the files over the limit anyway; one under it is still no document an assistant reads. */
const VIDEO_EXTENSIONS = new Set([
  "mp4",
  "m4v",
  "mov",
  "webm",
  "mkv",
  "avi",
  "wmv",
  "flv",
  "mpg",
  "mpeg",
  "3gp",
  "ogv",
]);

/** A downloaded file the mirror copies, as its rows describe it; its hash on disk comes from the app (`mirrorEntry`). */
export interface MirrorCandidate {
  id: string;
  /** Where the file is, `Documents/…`. */
  path: string;
  moduleCode: ModuleCode | null;
  /** ILIAS's title of the file. */
  title: string;
  /** ILIAS's page of the folder the file is in. */
  iliasUrl: string | null;
  /** ILIAS's change date as listed. */
  changed: IsoDate | null;
  /** The pages that changed since the student last opened it; "unknown" without page texts; null without a new version. */
  newPages: readonly PageRange[] | "unknown" | null;
  /** Gone from ILIAS (itself or a folder above); the file stays on the device and so on the server. */
  removed: boolean;
  /** The bytes the sync wrote: while the file has this size and time it is the sync's, and its hash is known without a read. */
  synced: { sha256: string; bytes: number; modifiedAt: number | null };
  /** For the queue's order: the oldest download goes first. */
  downloadedAt: number;
}

/** A candidate with its bytes as they are on disk now. */
export interface MirrorEntry extends MirrorCandidate {
  sha256: string;
  size: number;
  /** The student changed the file (annotations): its hash isn't ILIAS's. */
  edited: boolean;
}

function isVideo(row: DocumentRow): boolean {
  return row.type === "mob" || VIDEO_EXTENSIONS.has((row.extension ?? "").toLowerCase());
}

/**
 * The files to copy: on disk as a row's file, not deleted by the student, no video, within the limit. The student's own files
 * (`ownFiles.ts`) are not among them: no row holds them, and the consent names ILIAS's documents only.
 */
export function mirrorCandidatesOf(rows: {
  tree: DocumentTree;
  states: readonly DocumentStateRow[];
}): MirrorCandidate[] {
  const { tree } = rows;
  const states = new Map(rows.states.map((state) => [state.id, state]));
  const candidates: MirrorCandidate[] = [];
  for (const row of tree.documents.values()) {
    if (row.deletedAt !== null || row.sha256 === null || row.bytes === null) continue;
    if (row.bytes > MIRROR_MAX_BYTES || isVideo(row)) continue;
    const path = documentPath(tree, row.id);
    if (path === null) continue;
    const version = states.get(row.id)?.newVersion ?? null;
    candidates.push({
      id: row.id,
      path,
      moduleCode: tree.courses.get(row.courseId)?.moduleCode ?? null,
      title: row.title,
      iliasUrl: iliasUrlOf(tree, row.parentId),
      changed: row.modifiedDate as IsoDate | null,
      newPages: version ? version.changedPages : null,
      removed: row.removedAt !== null || isGone(tree, row.parentId),
      synced: { sha256: row.sha256, bytes: row.bytes, modifiedAt: row.fileModifiedAt },
      downloadedAt: row.downloadedAt ?? row.firstSeenAt,
    });
  }
  return candidates;
}

/** `mirrorCandidatesOf` over the store's rows. */
export async function mirrorCandidates(store: DocumentStore): Promise<MirrorCandidate[]> {
  const [tree, states] = await Promise.all([loadTree(store), store.states()]);
  return mirrorCandidatesOf({ tree, states });
}

/**
 * False once a refresh changed or moved the file after it was listed: what is read at its path may be ILIAS's next version or
 * another file, which taken for the student's notes would push out the ones the server holds. It goes with the next push.
 */
export function stillListed(
  placing: Placing,
  store: DocumentStore,
  { id, path, synced, downloadedAt }: MirrorCandidate,
): Promise<boolean> {
  // In the queue of what changes files and rows: a file goes into place before its row says so.
  return onTree(placing, store, (tree) => {
    const row = tree.documents.get(id);
    const same = row?.sha256 === synced.sha256 && (row.downloadedAt ?? row.firstSeenAt) === downloadedAt;
    return same && documentPath(tree, id) === path;
  });
}

/** The files to copy, and what became of the others, by the ids ILIAS has for them. */
export interface MirrorDocuments {
  candidates: MirrorCandidate[];
  /** The documents whose file the student deleted: its place, and the download it was (null when that isn't known). */
  deleted: ReadonlyMap<string, { path: string | null; downloadedAt: number | null }>;
  /** Documents ILIAS has under a new id, by the one before. One ILIAS shows again is a document of its own. */
  replaced: ReadonlyMap<string, string>;
}

/** All of it from one look at the rows: a refresh may give a file its new id while the files of an earlier look are hashed. */
export async function mirrorDocuments(store: DocumentStore): Promise<MirrorDocuments> {
  const [tree, states] = await Promise.all([loadTree(store), store.states()]);
  // Oldest first: of two documents that came after one, the later has its file.
  const rows = [...tree.documents.values()].sort((a, b) => a.firstSeenAt - b.firstSeenAt);
  return {
    candidates: mirrorCandidatesOf({ tree, states }),
    deleted: new Map(
      rows
        .filter((row) => row.deletedAt !== null)
        .map((row) => [row.id, { path: documentPath(tree, row.id), downloadedAt: row.downloadedAt }]),
    ),
    replaced: new Map(
      rows.flatMap((row) =>
        (row.replaces ?? [])
          .filter((before) => !tree.documents.has(before))
          .map((before): [string, string] => [before, row.id]),
      ),
    ),
  };
}

/**
 * The entries within the mirror's limit as they are on disk now: a file the student's edits grew past it stays home, as a
 * download over it never went (`mirrorCandidatesOf` checks only the size the sync wrote).
 */
export function withinMirrorLimit(entries: readonly MirrorEntry[]): MirrorEntry[] {
  return entries.filter((entry) => entry.size <= MIRROR_MAX_BYTES);
}

/** The candidate with the bytes the app found on disk. */
export function mirrorEntry(candidate: MirrorCandidate, disk: { sha256: string; size: number }): MirrorEntry {
  return { ...candidate, sha256: disk.sha256, size: disk.size, edited: disk.sha256 !== candidate.synced.sha256 };
}

/** The path in the manifest: the place in the student's folder, without `Documents/`. */
function manifestPath(path: string): string {
  const prefix = `${DOCUMENTS_DIR}/`;
  return path.startsWith(prefix) ? path.slice(prefix.length) : path;
}

const byPath = (a: { path: string }, b: { path: string }) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0);

/** One file as the manifest names it. */
export interface ManifestFile {
  path: string;
  sha256: string;
  size: number;
  module: string | null;
  title: string;
  iliasId: string;
  iliasUrl: string | null;
  changed: string | null;
  newPages: readonly (readonly [number, number])[] | "unknown" | null;
  removed: boolean;
  edited: boolean;
  /** An annotated version the device no longer has (`mirrorKeep.ts`); absent on every other file. */
  kept?: true;
}

export function manifestFile(entry: MirrorEntry): ManifestFile {
  const { newPages } = entry;
  return {
    path: manifestPath(entry.path),
    sha256: entry.sha256,
    size: entry.size,
    module: entry.moduleCode,
    title: entry.title,
    iliasId: entry.id,
    iliasUrl: entry.iliasUrl,
    changed: entry.changed,
    newPages:
      newPages === null || newPages === "unknown" ? newPages : newPages.map(({ from, to }) => [from, to] as const),
    removed: entry.removed,
    edited: entry.edited,
  };
}

/**
 * The manifest's text for the files whose blobs are on the server; `pending` counts those still to go. Keys in a fixed order
 * and files sorted by path, one per line: the same files give the same bytes.
 */
export function mirrorManifest(files: readonly ManifestFile[], meta: { writer: string; pending: number }): string {
  const lines = [...files]
    .sort(byPath)
    .map(({ path, sha256, size, module, title, iliasId, iliasUrl, changed, newPages, removed, edited, kept }) =>
      JSON.stringify({
        ...{ path, sha256, size, module, title, iliasId, iliasUrl, changed, newPages, removed, edited },
        ...(kept ? { kept } : {}),
      }),
    );
  const head = `{"format":${MIRROR_FORMAT},"writer":${JSON.stringify(meta.writer)},"pending":${meta.pending},"files":[`;
  return lines.length === 0 ? `${head}]}\n` : `${head}\n${lines.join(",\n")}\n]}\n`;
}

const textOr = (value: unknown): string | null => (typeof value === "string" ? value : null);

function readPages(value: unknown): ManifestFile["newPages"] {
  if (value === "unknown") return value;
  if (!Array.isArray(value)) return null;
  const ranges = value.flatMap((range: unknown) =>
    Array.isArray(range) && Number.isInteger(range[0]) && Number.isInteger(range[1])
      ? [[range[0] as number, range[1] as number] as const]
      : [],
  );
  return ranges.length === value.length ? ranges : null;
}

/** Null for what names no blob or no place: nothing can be said of it, and its blob is left alone. */
function readFile(value: unknown): ManifestFile | null {
  if (typeof value !== "object" || value === null) return null;
  const file = value as Record<keyof ManifestFile, unknown>;
  const { path, sha256, size, iliasId } = file;
  if (typeof path !== "string" || path === "" || typeof iliasId !== "string" || typeof size !== "number") return null;
  if (typeof sha256 !== "string" || !/^[0-9a-f]{64}$/.test(sha256)) return null;
  return {
    path,
    sha256,
    size,
    module: textOr(file.module),
    title: textOr(file.title) ?? path.slice(path.lastIndexOf("/") + 1),
    iliasId,
    iliasUrl: textOr(file.iliasUrl),
    changed: textOr(file.changed),
    newPages: readPages(file.newPages),
    removed: file.removed === true,
    edited: file.edited === true,
    ...(file.kept === true ? { kept: true as const } : {}),
  };
}

/**
 * A manifest the server holds: its writer and its files; "newer" when a later version of the app wrote it, which this one must
 * leave alone; null when it can't be read (cut off while it was written, not ours).
 */
export function readManifest(text: string): { writer: string; files: ManifestFile[] } | "newer" | null {
  try {
    const value = JSON.parse(text) as { format?: unknown; writer?: unknown; files?: unknown };
    if (typeof value.format === "number" && value.format > MIRROR_FORMAT) return "newer";
    if (value.format !== MIRROR_FORMAT || typeof value.writer !== "string" || !Array.isArray(value.files)) return null;
    return { writer: value.writer, files: value.files.map(readFile).filter((file) => file !== null) };
  } catch {
    return null;
  }
}
