/**
 * What stays on the student's server (the app's). Its copy may be the last one of what the student wrote into a file: downloads
 * are in no backup, and a folder can be out of reach (iCloud Drive off, another account, an SD card taken out). So a file missing
 * on this device says nothing by itself. Only two things take one off the server:
 * - the student deleted it: that file, not one of another device or an earlier download, which they may never have seen here, or
 * - another version of it is up in its place and the one there held nothing of the student's, or was this very file before they
 *   wrote more into it (`MirrorMine`).
 * Everything else stays in the manifest as it was. An annotated version this device no longer has stays beside the file under a
 * name of its own (`annotatedName`), marked `kept`.
 */
import { manifestFile, withinMirrorLimit, type ManifestFile, type MirrorEntry } from "./mirrorManifest";
import { annotatedName, nameKey, uniqueName } from "./names";

/**
 * The annotated files this device put on the server, by document: the download the student wrote into, and its versions that went
 * up since the manifest was last written.
 */
export type MirrorMine = Readonly<Record<string, { versions: readonly string[]; downloadedAt: number }>>;

/** An upload no manifest names yet, as it will: a push can end between the two. */
export interface MirrorUnnamed {
  file: ManifestFile;
  downloadedAt: number;
}

export interface MirrorKeepInput {
  /** The files on this device that can be read now. */
  entries: readonly MirrorEntry[];
  /** What the server's manifest names. */
  server: readonly ManifestFile[];
  /** What may be up without being named, oldest first. */
  unnamed: readonly MirrorUnnamed[];
  /** The documents whose file the student deleted, with the download it was; null when that isn't known. */
  deleted: ReadonlyMap<string, number | null>;
  /** Documents ILIAS has under a new id, by the one before (`DocumentRow.replaces`). */
  replaced: ReadonlyMap<string, string>;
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

/**
 * True when `now` is the file the server has, written into further: its download is the one that version came from, and it still
 * holds something of the student's (a file without, from another device or a folder put back, is none that goes on).
 */
function goesOn(mine: MirrorMine, there: ManifestFile, now: { downloadedAt: number | null; edited: boolean }): boolean {
  const last = mine[there.iliasId];
  return (
    now.edited && last !== undefined && last.versions.includes(there.sha256) && last.downloadedAt === now.downloadedAt
  );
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

export function keepOnServer(input: MirrorKeepInput): MirrorKept {
  const { entries, server, deleted, replaced, known, gone, mine } = input;
  const idOf = (file: ManifestFile) => replaced.get(file.iliasId) ?? file.iliasId;
  const within = withinMirrorLimit(entries);
  const up = new Map(within.filter((entry) => known.has(entry.sha256)).map((entry) => [entry.id, entry]));
  const named = new Set(server.map((file) => `${idOf(file)} ${file.sha256}`));
  const isNamed = (file: ManifestFile) => named.has(`${idOf(file)} ${file.sha256}`);
  // One the server's manifest names is up, also when a push that ran out of time hasn't asked for it yet.
  const arrived = input.unnamed.filter(
    ({ file }) => (known.has(file.sha256) || isNamed(file)) && !gone.has(file.sha256),
  );
  // While this device can't show a file, the last version it put up stands for it, also when the manifest that names it arrived
  // without its answer: the ones before it are no later than that one.
  const last = new Map<string, MirrorUnnamed>();
  for (const one of arrived) {
    const id = idOf(one.file);
    if (!up.has(id) && !deleted.has(id)) last.set(id, one);
  }
  const others: ManifestFile[] = [...last.values()].map((one) => one.file);
  const unnamed = arrived.filter(({ file }) => !isNamed(file));
  const dropped = new Set<string>();
  for (const there of [...server, ...unnamed.map((one) => one.file)]) {
    const id = idOf(there);
    const entry = up.get(id);
    const waiting = last.get(id);
    const deletedFrom = deleted.get(id);
    // A deleted file takes its own versions along, as one the student wrote more into does.
    const now =
      entry ??
      (waiting && { downloadedAt: waiting.downloadedAt, edited: waiting.file.edited }) ??
      (deletedFrom === undefined ? undefined : { downloadedAt: deletedFrom, edited: true });
    if (gone.has(there.sha256) || (entry?.sha256 ?? waiting?.file.sha256) === there.sha256) continue;
    if (there.kept) others.push(there);
    else if (!now) others.push(there);
    else if (!there.edited || goesOn(mine, there, now)) dropped.add(there.sha256);
    else others.push({ ...there, kept: true });
  }
  const files = placed([...up.values()].map(manifestFile), others);
  // Two documents with the same bytes share a blob.
  const blobs = new Set(files.map((file) => file.sha256));
  return { files, pending: within.length - up.size, drops: [...dropped].filter((sha) => !blobs.has(sha)).sort() };
}

/**
 * The entries the server's manifest doesn't name with these bytes, of those whose blob is in `up`: one may have gone up for another
 * document with the same bytes, and only this document says that it is this one's too.
 */
export function notNamed(
  entries: readonly MirrorEntry[],
  server: readonly ManifestFile[],
  up: ReadonlySet<string>,
): MirrorEntry[] {
  const named = new Set(server.map((file) => `${file.iliasId} ${file.sha256}`));
  return withinMirrorLimit(entries).filter(({ id, sha256 }) => up.has(sha256) && !named.has(`${id} ${sha256}`));
}

/** `MirrorMine` before these entries go up: a push may end before the manifest names them. */
export function mineBefore(mine: MirrorMine, uploads: readonly MirrorEntry[]): MirrorMine {
  const next = { ...mine };
  for (const { id, sha256, downloadedAt, edited } of uploads) {
    if (!edited) continue;
    const before = next[id];
    const versions = before?.downloadedAt === downloadedAt ? before.versions.filter((one) => one !== sha256) : [];
    next[id] = { versions: [...versions, sha256], downloadedAt };
  }
  return next;
}

export interface MirrorSettled {
  entries: readonly MirrorEntry[];
  known: ReadonlySet<string>;
  deleted: MirrorKeepInput["deleted"];
  replaced: MirrorKeepInput["replaced"];
  /** The uploads this manifest doesn't settle: their versions are still this device's. */
  open: readonly MirrorUnnamed[];
}

/**
 * `MirrorMine` once the manifest for these entries is up; what it says of files that can't be read now stays. Of a deleted file
 * nothing does: after a restored backup it would take along what came later.
 */
export function mineAfter(mine: MirrorMine, { entries, known, deleted, replaced, open }: MirrorSettled): MirrorMine {
  const waits = new Set(open.map(({ file }) => `${file.iliasId} ${file.sha256}`));
  const next = { ...mine };
  for (const [id, { versions, downloadedAt }] of Object.entries(mine)) {
    if (!deleted.has(replaced.get(id) ?? id)) continue;
    const left = versions.filter((sha) => waits.has(`${id} ${sha}`));
    if (left.length) next[id] = { versions: left, downloadedAt };
    else delete next[id];
  }
  for (const { id, sha256, downloadedAt, edited } of withinMirrorLimit(entries)) {
    if (!known.has(sha256)) continue;
    const before = mine[id]?.downloadedAt === downloadedAt ? mine[id].versions : [];
    const left = before.filter((sha) => sha !== sha256 && waits.has(`${id} ${sha}`));
    if (edited) next[id] = { versions: [...left, sha256], downloadedAt };
    else delete next[id];
  }
  return next;
}
