/**
 * The mirror's files with their bytes as they are on disk: a file still as the sync wrote it (same size
 * and time) has the row's hash without a read; one the student changed is hashed once per change and the hash kept by its size
 * and time (`MirrorValues.hashes`). Reading the size and time of a file evicted from iCloud Drive doesn't download it; only a
 * changed one is downloaded to be hashed. An upload reads the file (`readBytes`, which downloads it first) and names the blob by
 * the hash of the very bytes it sends, and only up to `MIRROR_MAX_BYTES`.
 */
import {
  MIRROR_MAX_BYTES,
  mirrorEntry,
  mirrorDocuments,
  stillListed,
  withinMirrorLimit,
  type MirrorCandidate,
  type MirrorDocuments,
  type MirrorEntry,
} from "@studium-autopilot/uni";
import type { Runtime } from "../runtime";
import type { FileHash, MirrorValues } from "./values";

type Hashes = Record<string, FileHash>;

export interface DiskEntries extends Pick<MirrorDocuments, "replaced"> {
  /** The documents whose file the student deleted, with the download it was. */
  deleted: ReadonlyMap<string, number | null>;
  entries: MirrorEntry[];
  /** The hash cache for the files of `entries` and for those that can't be read now; the rest is dropped. */
  hashes: Hashes;
}

/**
 * The folder the files are in now: the device's, an iCloud account's, or the one picked on Android; null while that one can't be
 * read.
 */
export async function placeOf(rt: Runtime): Promise<string | null> {
  const { active, account } = rt.device.documentStorage;
  const picked = await rt.deps.deviceMarker?.folder?.();
  return picked === null ? null : [active, account ?? "", picked ?? ""].join(" ");
}

const asListed = ({ docs }: Runtime, one: MirrorCandidate) => stillListed(docs.placing, docs.store, one);

export async function diskEntries(rt: Runtime): Promise<DiskEntries> {
  const { files } = rt.deps;
  const cache: MirrorValues["hashes"] = rt.device.mirror.hashes;
  const hashes: Hashes = {};
  const entries: MirrorEntry[] = [];
  const { candidates, deleted: rows, replaced } = await mirrorDocuments(rt.docs.store);
  const deleted = new Map<string, number | null>();
  // It may have been deleted in another folder: it counts only where the folder can be read and the file isn't there.
  if (rows.size > 0 && (await placeOf(rt)) !== null)
    for (const [id, { path, downloadedAt }] of rows)
      if (path !== null && (await files.stat(path).catch(() => "unknown")) === null) deleted.set(id, downloadedAt);
  for (const candidate of candidates) {
    const info = await files.stat(candidate.path).catch(() => null);
    const { synced, downloadedAt } = candidate;
    const last = cache[candidate.id];
    const cached = last?.downloadedAt === downloadedAt ? last : undefined;
    if (info === null) {
      // Back as a placeholder, only this says that the student wrote into it.
      if (cached) hashes[candidate.id] = cached;
      continue;
    }
    if (info.size === null || info.modifiedAt === null) {
      // An old-style iCloud placeholder tells neither: the last hash known stands until iCloud has the file again.
      if (cached) hashes[candidate.id] = cached;
      entries.push(mirrorEntry(candidate, cached ?? { sha256: synced.sha256, size: synced.bytes }));
      continue;
    }
    const { size, modifiedAt } = info;
    if (size === synced.bytes && modifiedAt === synced.modifiedAt) {
      entries.push(mirrorEntry(candidate, { sha256: synced.sha256, size }));
      continue;
    }
    // One from before its download was kept may be an earlier download's: only the file's own size and time say that it isn't.
    const known =
      last?.size === size && last.modifiedAt === modifiedAt && (last.downloadedAt ?? downloadedAt) === downloadedAt;
    const sha256 = known ? last.sha256 : await files.hashFile(candidate.path).catch(() => null);
    // A file iCloud couldn't hand over in time is left for the next push.
    if (sha256 === null) {
      if (cached) hashes[candidate.id] = cached;
      continue;
    }
    if (sha256 !== synced.sha256 && !known && !(await asListed(rt, candidate))) continue;
    if (sha256 !== synced.sha256) hashes[candidate.id] = { size, modifiedAt, sha256, downloadedAt };
    entries.push(mirrorEntry(candidate, { sha256, size }));
  }
  return {
    // One the student's notes grew past the limit never goes: counted in, it would ask the server at every push.
    entries: withinMirrorLimit(entries),
    hashes,
    deleted,
    replaced,
  };
}

/**
 * The bytes to upload for `entry`, and the entry as those bytes are: a file changed since it was hashed goes under its new hash,
 * never a wrong one, and the cache learns it. Null when the file can't be read (gone, iCloud didn't hand it over) or is no
 * longer the file that was listed.
 */
export async function blobOf(
  rt: Runtime,
  entry: MirrorEntry,
  hashes: Hashes,
): Promise<{ bytes: Uint8Array; entry: MirrorEntry } | null> {
  const bytes = await rt.deps.files.readBytes(entry.path).catch(() => null);
  // A file that grew past the cap since it was listed (the student's edits) stays off the server, as larger files do.
  if (bytes === null || bytes.length > MIRROR_MAX_BYTES) return null;
  const sha256 = await rt.deps.sha256(bytes);
  if (sha256 === entry.sha256) return { bytes, entry };
  if (sha256 !== entry.synced.sha256 && !(await asListed(rt, entry))) return null;
  const info = await rt.deps.files.stat(entry.path).catch(() => null);
  if (sha256 !== entry.synced.sha256 && info?.modifiedAt != null)
    hashes[entry.id] = {
      size: bytes.length,
      modifiedAt: info.modifiedAt,
      sha256,
      downloadedAt: entry.downloadedAt,
    };
  else delete hashes[entry.id];
  return { bytes, entry: mirrorEntry(entry, { sha256, size: bytes.length }) };
}
