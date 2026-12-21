/**
 * What the mirror copies to the student's own server (the app's docs/mirror.md) and the manifest that names it: every downloaded
 * ILIAS file up to the automatic download limit, videos left out, under the name the sync gave it, with its bytes as they are on
 * disk. The manifest is deterministic (fixed key order, files sorted by path), so an unchanged tree gives the same bytes and the
 * app sends nothing. It is metadata for the MCP server there: bytes are only ever read from `blobs/<sha256>`.
 */
import type { IsoDate, ModuleCode } from "@studium-autopilot/core";
import { AUTO_DOWNLOAD_MAX_BYTES } from "./download";
import { DOCUMENTS_DIR } from "./fileSystem";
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
 * (`ownFiles.ts`) are not among them: no row holds them, and the consent names ILIAS's documents only (docs/mirror.md › What).
 */
export function mirrorCandidatesOf(rows: {
  tree: DocumentTree;
  states: readonly DocumentStateRow[];
}): MirrorCandidate[] {
  const { tree } = rows;
  const states = new Map(rows.states.map((state) => [state.id, state]));
  const candidates: MirrorCandidate[] = [];
  for (const row of tree.documents.values()) {
    if (row.file !== "local" || row.deletedAt !== null || row.sha256 === null || row.bytes === null) continue;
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

/**
 * The manifest's text for the entries whose blobs are on the server; `pending` counts those still to go. Keys in a fixed order
 * and files sorted by path, one per line: the same tree gives the same bytes.
 */
export function mirrorManifest(entries: readonly MirrorEntry[], meta: { writer: string; pending: number }): string {
  const files = entries
    .map((entry) => ({ ...entry, path: manifestPath(entry.path) }))
    .sort(byPath)
    .map((entry) =>
      JSON.stringify({
        path: entry.path,
        sha256: entry.sha256,
        size: entry.size,
        module: entry.moduleCode,
        title: entry.title,
        iliasId: entry.id,
        iliasUrl: entry.iliasUrl,
        changed: entry.changed,
        newPages:
          entry.newPages === null || entry.newPages === "unknown"
            ? entry.newPages
            : entry.newPages.map((range) => [range.from, range.to]),
        removed: entry.removed,
        edited: entry.edited,
      }),
    );
  const head = `{"format":${MIRROR_FORMAT},"writer":${JSON.stringify(meta.writer)},"pending":${meta.pending},"files":[`;
  return files.length === 0 ? `${head}]}\n` : `${head}\n${files.join(",\n")}\n]}\n`;
}

/** A manifest the server holds: its writer and the blobs it names; null when it is none of ours (another format, not JSON). */
export function readManifest(text: string): { writer: string; blobs: string[] } | null {
  try {
    const value = JSON.parse(text) as { format?: unknown; writer?: unknown; files?: unknown };
    if (value.format !== MIRROR_FORMAT || typeof value.writer !== "string" || !Array.isArray(value.files)) return null;
    const blobs = value.files.flatMap((file: { sha256?: unknown }) =>
      typeof file?.sha256 === "string" && /^[0-9a-f]{64}$/.test(file.sha256) ? [file.sha256] : [],
    );
    return { writer: value.writer, blobs };
  } catch {
    return null;
  }
}
