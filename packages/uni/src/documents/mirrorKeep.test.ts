import { describe, expect, it } from "vitest";
import { keepOnServer, mineAfter, type MirrorKeepInput } from "./mirrorKeep";
import { manifestFile, MIRROR_MAX_BYTES, type ManifestFile, type MirrorEntry } from "./mirrorManifest";

const sha = (c: string) => c.repeat(64);
/** A file on this device; `synced` is ILIAS's version, so another hash is the student's. */
const entry = (id: string, hash: string, more: Partial<MirrorEntry> & { synced?: never; ilias?: string } = {}) => {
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
const there = (one: MirrorEntry, more: Partial<ManifestFile> = {}) => ({ ...manifestFile(one), ...more });

/** All blobs of both sides are up unless `known` says otherwise. */
function keep(input: Partial<MirrorKeepInput>) {
  const { entries = [], server = [] } = input;
  const { files, pending, drops } = keepOnServer({
    entries,
    server,
    deleted: new Set(),
    known: new Set([...entries, ...server].map((file) => file.sha256)),
    gone: new Set(),
    mine: {},
    ...input,
  });
  return { files: files.map((file) => [file.path, file.sha256[0], file.kept === true]), pending, drops };
}

describe("what stays on the student's server", () => {
  it("keeps what this device can't show: not loaded again yet, not readable, in no row", () => {
    const server = [there(entry("1", sha("a"))), there(entry("2", sha("b"), { ilias: sha("c") }))];
    expect(keep({ server })).toEqual({
      files: [
        ["S100/1.pdf", "a", false],
        ["S100/2.pdf", "b", false],
      ],
      pending: 0,
      drops: [],
    });
  });

  it("takes off what the student deleted, and ILIAS's old version once the new one is up", () => {
    const server = [there(entry("1", sha("a"), { ilias: sha("f") })), there(entry("2", sha("b")))];
    const entries = [entry("2", sha("c"))];
    const deleted = new Set(["1"]);
    expect(keep({ server, entries, deleted })).toEqual({
      files: [["S100/2.pdf", "c", false]],
      pending: 0,
      drops: [sha("a"), sha("b")],
    });
    // Until then the old one stays.
    const known = new Set([sha("a"), sha("b")]);
    expect(keep({ server, entries, deleted, known })).toEqual({
      files: [["S100/2.pdf", "b", false]],
      pending: 1,
      drops: [sha("a")],
    });
  });

  it("keeps an annotated version beside another file in its place, each under a name of its own", () => {
    const annotated = there(entry("1", sha("b"), { ilias: sha("a") }));
    const first = keepOnServer({
      entries: [entry("1", sha("a"), { downloadedAt: 9 })],
      server: [annotated],
      deleted: new Set(),
      known: new Set([sha("a"), sha("b")]),
      gone: new Set(),
      mine: { 1: { sha256: sha("b"), downloadedAt: 1 } },
    });
    expect(first.drops).toEqual([]);
    expect(first.files.map((file) => [file.path, file.sha256[0], file.kept])).toEqual([
      ["S100/1.pdf", "a", undefined],
      ["S100/1 (mit Notizen).pdf", "b", true],
    ]);
    // It stays under that name, also when the student writes into the new file, loses that one too, or deletes it.
    const again = [entry("1", sha("c"), { ilias: sha("a"), downloadedAt: 9 })];
    const kept = ["S100/1 (mit Notizen).pdf", "b", true];
    expect(keep({ server: first.files, entries: again }).files).toEqual([["S100/1.pdf", "c", false], kept]);
    expect(keep({ server: first.files, entries: [], deleted: new Set(["1"]) })).toMatchObject({
      files: [kept],
      drops: [sha("a")],
    });
    const second = [first.files[1], there(again[0] as MirrorEntry)].filter((file) => file !== undefined);
    expect(keep({ server: second, entries: [entry("1", sha("a"), { downloadedAt: 20 })] }).files).toEqual([
      ["S100/1.pdf", "a", false],
      kept,
      ["S100/1 (mit Notizen) (2).pdf", "c", true],
    ]);
  });

  it("keeps an annotated file where it is when ILIAS's new version went beside it", () => {
    const fresh = entry("1", sha("c"), { path: "Documents/S100/1 (neue Fassung).pdf", downloadedAt: 9 });
    expect(keep({ entries: [fresh], server: [there(entry("1", sha("b"), { ilias: sha("a") }))] }).files).toEqual([
      ["S100/1 (neue Fassung).pdf", "c", false],
      ["S100/1.pdf", "b", true],
    ]);
  });

  it("replaces an annotated version only by the same file written into further", () => {
    const server = [there(entry("1", sha("b"), { ilias: sha("a") }))];
    const mine = { 1: { sha256: sha("b"), downloadedAt: 1 } };
    const further = entry("1", sha("c"), { ilias: sha("a") });
    expect(keep({ server, entries: [further], mine })).toMatchObject({
      files: [["S100/1.pdf", "c", false]],
      drops: [sha("b")],
    });
    // Loaded again in between, and then written into: another file, whose notes are others.
    expect(keep({ server, entries: [{ ...further, downloadedAt: 9 }], mine }).drops).toEqual([]);
    expect(keep({ server, entries: [further] }).drops).toEqual([]);
  });

  it("is the device's file again when that one comes back", () => {
    const notes = entry("1", sha("b"), { ilias: sha("a") });
    const server = [there(entry("1", sha("a"))), there(notes, { path: "S100/1 (mit Notizen).pdf", kept: true })];
    expect(keep({ server, entries: [notes] })).toEqual({
      files: [["S100/1.pdf", "b", false]],
      pending: 0,
      drops: [sha("a")],
    });
  });

  it("keeps the version there when the one here grew past the limit, and a blob another file still names", () => {
    const grown = entry("1", sha("c"), { ilias: sha("a"), size: MIRROR_MAX_BYTES + 1 });
    expect(keep({ server: [there(entry("1", sha("a")))], entries: [grown] })).toMatchObject({
      files: [["S100/1.pdf", "a", false]],
      drops: [],
    });
    const twins = [there(entry("1", sha("a"))), there(entry("2", sha("a")))];
    expect(keep({ server: twins, deleted: new Set(["1"]) })).toMatchObject({
      files: [["S100/2.pdf", "a", false]],
      drops: [],
    });
  });

  it("names nothing the server no longer holds", () => {
    expect(keep({ server: [there(entry("1", sha("a")))], gone: new Set([sha("a")]) }).files).toEqual([]);
  });

  it("remembers the annotated files that are up, and forgets none it can't read now", () => {
    const mine = { 1: { sha256: sha("b"), downloadedAt: 1 }, 2: { sha256: sha("d"), downloadedAt: 1 } };
    const entries = [
      entry("2", sha("a")),
      entry("3", sha("e"), { ilias: sha("a") }),
      entry("4", sha("f"), { ilias: "x" }),
    ];
    expect(mineAfter(mine, entries, new Set([sha("a"), sha("e")]))).toEqual({
      1: mine[1],
      3: { sha256: sha("e"), downloadedAt: 1 },
    });
  });
});
