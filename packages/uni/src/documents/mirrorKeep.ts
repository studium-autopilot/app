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
 * up since the manifest was last written, oldest first.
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
 * What this device knows of its uploads, under the ids ILIAS has for the documents now: each push starts with this, so one
 * document's versions are one list, in their order.
 */
export function underNewIds(
  { mine, unnamed }: { mine: MirrorMine; unnamed: readonly MirrorUnnamed[] },
  replaced: ReadonlyMap<string, string>,
): { mine: MirrorMine; unnamed: readonly MirrorUnnamed[] } {
  const now = (id: string) => replaced.get(id) ?? id;
  return {
    mine: Object.fromEntries(Object.entries(mine).map(([id, was]) => [now(id), was])),
    unnamed: unnamed.map((one) => ({ ...one, file: { ...one.file, iliasId: now(one.file.iliasId) } })),
  };
}

/**
 * True when `now` is the file the server has, written into further: its download is the one that version came from, and it still
 * holds something of the student's (a file without, from another device or a folder put back, is none that goes on).
 */
function goesOn(
  last: MirrorMine[string] | undefined,
  there: ManifestFile,
  now: { downloadedAt: number | null; edited: boolean },
): boolean {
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
  const unnamed = input.unnamed.filter(
    ({ file }) => known.has(file.sha256) && !gone.has(file.sha256) && !named.has(`${idOf(file)} ${file.sha256}`),
  );
  // While this device can't show a file, the last version it put up stands for it: an upload no manifest names yet, or the one the
  // manifest names when that is the later of the two (its answer got lost, or the time ran out while the blobs were asked for).
  const age = (file: ManifestFile) => mine[idOf(file)]?.versions.indexOf(file.sha256) ?? -1;
  // The order is that of one download, its file without notes first, also when the student took them out again: an upload of
  // another download has no place in it.
  const older = (one: MirrorUnnamed, than: MirrorUnnamed) =>
    one.downloadedAt === than.downloadedAt &&
    one.downloadedAt === mine[idOf(one.file)]?.downloadedAt &&
    age(one.file) < age(than.file);
  const last = new Map<string, MirrorUnnamed>();
  for (const one of unnamed) {
    const id = idOf(one.file);
    const before = last.get(id);
    if (!up.has(id) && !deleted.has(id) && !(before && older(one, before))) last.set(id, one);
  }
  for (const file of server) {
    const one = last.get(idOf(file));
    if (one && !file.kept && !gone.has(file.sha256) && older(one, { ...one, file }))
      last.set(idOf(file), { ...one, file });
  }
  const others: ManifestFile[] = [...last.values()].map((one) => one.file);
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
    else if (!there.edited || goesOn(mine[id], there, now)) dropped.add(there.sha256);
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
  /** The uploads this manifest doesn't settle: their versions are still this device's. */
  open: readonly MirrorUnnamed[];
}

/**
 * `MirrorMine` once the manifest for these entries is up; what it says of files that can't be read now stays. Of a deleted file
 * nothing does: after a restored backup it would take along what came later.
 */
export function mineAfter(mine: MirrorMine, { entries, known, deleted, open }: MirrorSettled): MirrorMine {
  const waits = new Set(open.map(({ file }) => `${file.iliasId} ${file.sha256}`));
  const settled = new Map(withinMirrorLimit(entries).flatMap((one) => (known.has(one.sha256) ? [[one.id, one]] : [])));
  const next: Record<string, MirrorMine[string]> = {};
  for (const [id, { versions, downloadedAt }] of Object.entries(mine)) {
    const now = settled.get(id);
    const left = versions.filter((sha) => waits.has(`${id} ${sha}`));
    if (!now && !deleted.has(id)) next[id] = { versions, downloadedAt };
    else if (left.length && (!now || (now.edited && now.downloadedAt === downloadedAt)))
      next[id] = { versions: left, downloadedAt };
  }
  for (const { id, sha256, downloadedAt, edited } of settled.values()) {
    const left = (next[id]?.versions ?? []).filter((sha) => sha !== sha256);
    if (edited) next[id] = { versions: [...left, sha256], downloadedAt };
  }
  return next;
}
