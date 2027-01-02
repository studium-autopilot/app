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
  mirrorCandidates,
  withinMirrorLimit,
  type MirrorEntry,
} from "@studium-autopilot/uni";
import type { Runtime } from "../runtime";
import type { FileHash, MirrorValues } from "./values";

type Hashes = Record<string, FileHash>;

export interface DiskEntries {
  entries: MirrorEntry[];
  /** The hash cache for the files of `entries` and for those that can't be read now; the rest is dropped. */
  hashes: Hashes;
  /** The documents whose file the student deleted, with the download it was; null when that isn't known. */
  deleted: ReadonlyMap<string, number | null>;
  /** Documents ILIAS has under a new id, by the one before. */
  replaced: ReadonlyMap<string, string>;
}

export async function diskEntries(rt: Runtime): Promise<DiskEntries> {
  const { files } = rt.deps;
  const cache: MirrorValues["hashes"] = rt.device.mirror.hashes;
  const hashes: Hashes = {};
  const entries: MirrorEntry[] = [];
  for (const candidate of await mirrorCandidates(rt.docs.store)) {
    const info = await files.stat(candidate.path).catch(() => null);
    const { synced, downloadedAt } = candidate;
    const last = cache[candidate.id];
    const cached = last && (last.downloadedAt ?? downloadedAt) === downloadedAt ? last : undefined;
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
    const known = cached && cached.size === size && cached.modifiedAt === modifiedAt;
    const sha256 = known ? cached.sha256 : await files.hashFile(candidate.path).catch(() => null);
    // A file iCloud couldn't hand over in time is left for the next push.
    if (sha256 === null) {
      if (cached) hashes[candidate.id] = cached;
      continue;
    }
    if (sha256 !== synced.sha256) hashes[candidate.id] = { size, modifiedAt, sha256, downloadedAt };
    entries.push(mirrorEntry(candidate, { sha256, size }));
  }
  const rows = await rt.docs.store.documents();
  return {
    // One the student's notes grew past the limit never goes: counted in, it would ask the server at every push.
    entries: withinMirrorLimit(entries),
    hashes,
    deleted: new Map(
      rows.flatMap((row): [string, number | null][] => (row.deletedAt === null ? [] : [[row.id, row.downloadedAt]])),
    ),
    replaced: new Map(rows.flatMap((row) => (row.replaces ?? []).map((before): [string, string] => [before, row.id]))),
  };
}

/**
 * The bytes to upload for `entry`, and the entry as those bytes are: a file changed since it was hashed goes under its new hash,
 * never a wrong one, and the cache learns it. Null when the file can't be read (gone, iCloud didn't hand it over).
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
