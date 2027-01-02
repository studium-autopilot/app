/** Files on this device and on the student's server for the tests of what stays there. */
import { keepOnServer, type MirrorKeepInput } from "./mirrorKeep";
import { manifestFile, type ManifestFile, type MirrorEntry } from "./mirrorManifest";

export const sha = (c: string) => c.repeat(64);
/** A file on this device; `synced` is ILIAS's version, so another hash is the student's. */
export const entry = (
  id: string,
  hash: string,
  more: Partial<MirrorEntry> & { synced?: never; ilias?: string } = {},
) => {
  const { ilias = hash, ...rest } = more;
  const made: MirrorEntry = {
    id,
    path: `Documents/S100/${id}.pdf`,
    moduleCode: "S100",
    title: id,
    iliasUrl: null,
    changed: null,
    newPages: null,
    removed: false,
    synced: { sha256: ilias, bytes: 10, modifiedAt: 1 },
    downloadedAt: 1,
    sha256: hash,
    size: 10,
    edited: hash !== ilias,
    ...rest,
  };
  return made;
};
export const there = (one: MirrorEntry, more: Partial<ManifestFile> = {}) => ({ ...manifestFile(one), ...more });

/** All blobs of both sides are up unless `known` says otherwise. */
export function keep(input: Partial<MirrorKeepInput>) {
  const { entries = [], server = [] } = input;
  const { files, pending, drops } = keepOnServer({
    entries,
    server,
    unnamed: [],
    deleted: new Map(),
    replaced: new Map(),
    known: new Set([...entries, ...server].map((file) => file.sha256)),
    gone: new Set(),
    mine: {},
    ...input,
  });
  return { files: files.map((file) => [file.path, file.sha256[0], file.kept === true]), pending, drops };
}
