/**
 * What stays on the student's server (the app's). Its copy may be the last one of what the student wrote into a file: downloads
 * are in no backup, and a folder can be out of reach (iCloud Drive off, another account, an SD card taken out). So a file missing
 * on this device says nothing by itself. Only two things take one off the server:
 * - the student deleted it, or
 * - another version of it is up in its place and the one there held nothing of the student's, or was this very file before they
 *   wrote more into it (`MirrorMine`).
 * Everything else stays in the manifest as it was. An annotated version this device no longer has stays beside the file under a
 * name of its own (`annotatedName`), marked `kept`.
 */
import { manifestFile, withinMirrorLimit, type ManifestFile, type MirrorEntry } from "./mirrorManifest";
import { annotatedName, nameKey, uniqueName } from "./names";

/** The annotated files this device put on the server, by document: the version, and the download the student wrote into. */
export type MirrorMine = Readonly<Record<string, { sha256: string; downloadedAt: number }>>;

export interface MirrorKeepInput {
  /** The files on this device that can be read now. */
  entries: readonly MirrorEntry[];
  /** What the server's manifest names. */
  server: readonly ManifestFile[];
  /** The documents whose file the student deleted. */
  deleted: ReadonlySet<string>;
  /** Blobs the server holds, as far as this device knows. */
  known: ReadonlySet<string>;
  /** Blobs the server said it doesn't hold: nothing of them is left to keep. */
  gone: ReadonlySet<string>;
  mine: MirrorMine;
}

export interface MirrorKept {
  /** The manifest's files. */
  files: ManifestFile[];
  /** Files of this device whose blob isn't up yet. */
  pending: number;
  /** Blobs the manifest named and now no longer does: for deleting once it is up. */
  drops: string[];
}

/** True when `entry` is the file the server has, written into further: its download is the one that version came from. */
function goesOn(mine: MirrorMine, there: ManifestFile, entry: MirrorEntry): boolean {
  const last = mine[entry.id];
  return last !== undefined && last.sha256 === there.sha256 && last.downloadedAt === entry.downloadedAt;
}

/** The files with a path each of its own, as the server's reader needs: this device's first, then the others by their name. */
function placed(own: readonly ManifestFile[], others: readonly ManifestFile[]): ManifestFile[] {
  const taken = new Set(own.map((file) => nameKey(file.path)));
  const files = [...own];
  for (const file of [...others].sort((a, b) => (a.path + a.sha256 < b.path + b.sha256 ? -1 : 1))) {
    let { path } = file;
    if (taken.has(nameKey(path))) {
      const dir = path.slice(0, path.lastIndexOf("/") + 1);
      const name = path.slice(dir.length);
      const inDir = [...taken]
        .filter((one) => one.startsWith(nameKey(dir)))
        .map((one) => one.slice(nameKey(dir).length));
      path = dir + uniqueName(file.edited ? annotatedName(name) : name, new Set(inDir));
    }
    taken.add(nameKey(path));
    files.push({ ...file, path });
  }
  return files;
}

export function keepOnServer({ entries, server, deleted, known, gone, mine }: MirrorKeepInput): MirrorKept {
  const within = withinMirrorLimit(entries);
  const up = new Map(within.filter((entry) => known.has(entry.sha256)).map((entry) => [entry.id, entry]));
  const others: ManifestFile[] = [];
  const dropped = new Set<string>();
  for (const there of server) {
    const now = up.get(there.iliasId);
    if (gone.has(there.sha256) || now?.sha256 === there.sha256) continue;
    if (there.kept) others.push(there);
    else if (deleted.has(there.iliasId)) dropped.add(there.sha256);
    else if (!now) others.push(there);
    else if (!there.edited || goesOn(mine, there, now)) dropped.add(there.sha256);
    else others.push({ ...there, kept: true });
  }
  const files = placed([...up.values()].map(manifestFile), others);
  // Two documents with the same bytes share a blob.
  const named = new Set(files.map((file) => file.sha256));
  return { files, pending: within.length - up.size, drops: [...dropped].filter((sha) => !named.has(sha)).sort() };
}

/** `MirrorMine` once the manifest for these entries is up; what it says of files that can't be read now stays. */
export function mineAfter(mine: MirrorMine, entries: readonly MirrorEntry[], known: ReadonlySet<string>): MirrorMine {
  const next: Record<string, { sha256: string; downloadedAt: number }> = { ...mine };
  for (const { id, sha256, downloadedAt, edited } of withinMirrorLimit(entries)) {
    if (!known.has(sha256)) continue;
    if (edited) next[id] = { sha256, downloadedAt };
    else delete next[id];
  }
  return next;
}
