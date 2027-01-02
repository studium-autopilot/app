import { describe, expect, it } from "vitest";
import { keepOnServer, mineAfter, mineBefore, notNamed, underNewIds, type MirrorKeepInput } from "./mirrorKeep";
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
    const deleted = new Map([["1", 1]]);
    const mine = { 1: { versions: [sha("a")], downloadedAt: 1 } };
    expect(keep({ server, entries, deleted, mine })).toEqual({
      files: [["S100/2.pdf", "c", false]],
      pending: 0,
      drops: [sha("a"), sha("b")],
    });
    // Until then the old one stays.
    const known = new Set([sha("a"), sha("b")]);
    expect(keep({ server, entries, deleted, mine, known })).toEqual({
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
      unnamed: [],
      deleted: new Map(),
      replaced: new Map(),
      known: new Set([sha("a"), sha("b")]),
      gone: new Set(),
      mine: { 1: { versions: [sha("b")], downloadedAt: 1 } },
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
    expect(keep({ server: first.files, entries: [], deleted: new Map([["1", 1]]) })).toMatchObject({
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
    const mine = { 1: { versions: [sha("b")], downloadedAt: 1 } };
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

  it("keeps notes of another device or an earlier download when the student deletes the file they have here", () => {
    const server = [there(entry("1", sha("b"), { ilias: sha("a") }))];
    const kept = { files: [["S100/1.pdf", "b", true]], drops: [] };
    expect(keep({ server, deleted: new Map([["1", 1]]) })).toMatchObject(kept);
    const mine = { 1: { versions: [sha("b")], downloadedAt: 1 } };
    for (const download of [9, null])
      expect(keep({ server, deleted: new Map([["1", download]]), mine })).toMatchObject(kept);
    expect(keep({ server, deleted: new Map([["1", 1]]), mine })).toMatchObject({ files: [], drops: [sha("b")] });
  });

  it("keeps the version there when the one here grew past the limit, and a blob another file still names", () => {
    const grown = entry("1", sha("c"), { ilias: sha("a"), size: MIRROR_MAX_BYTES + 1 });
    expect(keep({ server: [there(entry("1", sha("a")))], entries: [grown] })).toMatchObject({
      files: [["S100/1.pdf", "a", false]],
      drops: [],
    });
    const twins = [there(entry("1", sha("a"))), there(entry("2", sha("a")))];
    expect(keep({ server: twins, deleted: new Map([["1", 1]]) })).toMatchObject({
      files: [["S100/2.pdf", "a", false]],
      drops: [],
    });
  });

  it("knows a file ILIAS replaced under a new id, before and after the new one is loaded", () => {
    const replaced = new Map([["1", "2"]]);
    const old = entry("1", sha("a"));
    const path = old.path;
    // The successor took over the file, so the same bytes are up already.
    expect(keep({ server: [there(old)], entries: [entry("2", sha("a"), { path })], replaced }).files).toEqual([
      ["S100/1.pdf", "a", false],
    ]);
    const fresh = entry("2", sha("c"), { path, downloadedAt: 9 });
    expect(keep({ server: [there(old)], entries: [fresh], replaced })).toMatchObject({
      files: [["S100/1.pdf", "c", false]],
      drops: [sha("a")],
    });
    expect(keep({ server: [there(old)], deleted: new Map([["2", 1]]), replaced })).toMatchObject({
      files: [],
      drops: [sha("a")],
    });

    const annotated = there(entry("1", sha("b"), { ilias: sha("a") }));
    const was = { mine: { 1: { versions: [sha("b")], downloadedAt: 1 } }, unnamed: [] };
    const { mine } = underNewIds(was, replaced);
    expect(keep({ server: [annotated], entries: [fresh], replaced, mine }).files).toEqual([
      ["S100/1.pdf", "c", false],
      ["S100/1 (mit Notizen).pdf", "b", true],
    ]);
    const further = entry("2", sha("d"), { path, ilias: sha("a") });
    expect(keep({ server: [annotated], entries: [further], replaced, mine })).toMatchObject({
      files: [["S100/1.pdf", "d", false]],
      drops: [sha("b")],
    });
  });

  it("settles what went up before a manifest that failed: named, replaced or off, as if it had been named", () => {
    const first = entry("1", sha("b"), { ilias: sha("a") });
    const second = entry("1", sha("c"), { ilias: sha("a") });
    const third = entry("1", sha("d"), { ilias: sha("a") });
    const server = [there(first)];
    const unnamed = [{ file: there(second), downloadedAt: 1 }];
    const known = new Set([sha("b"), sha("c"), sha("d")]);
    const mine = mineBefore(mineBefore({ 1: { versions: [sha("b")], downloadedAt: 1 } }, [second]), [third]);
    expect(mine[1]?.versions).toEqual([sha("b"), sha("c"), sha("d")]);
    const settle = (more: Partial<MirrorKeepInput>) => keep({ server, unnamed, known, mine, ...more });
    expect(settle({ entries: [third] })).toMatchObject({
      files: [["S100/1.pdf", "d", false]],
      drops: [sha("b"), sha("c")],
    });
    expect(settle({ deleted: new Map([["1", 1]]) })).toMatchObject({ files: [], drops: [sha("b"), sha("c")] });
    // The file is out of reach since: the last version up is the one with all the notes.
    expect(settle({})).toMatchObject({ files: [["S100/1.pdf", "c", false]], drops: [sha("b")] });
    // It never arrived, or the manifest did and only its answer got lost.
    expect(settle({ gone: new Set([sha("c")]) }).files).toEqual([["S100/1.pdf", "b", false]]);
    expect(settle({ server: [there(second)] })).toMatchObject({ files: [["S100/1.pdf", "c", false]], drops: [] });
    // Two ended that way: the version the manifest names is the later one.
    const both = [...unnamed, { file: there(third), downloadedAt: 1 }];
    expect(settle({ server: [there(third)], unnamed: both })).toMatchObject({
      files: [["S100/1.pdf", "d", false]],
      drops: [sha("c")],
    });
    // Also when the time ran out before the server was asked for that one, or right after it.
    for (const waiting of [both, unnamed])
      expect(settle({ server: [there(third)], unnamed: waiting, known: new Set([sha("c")]) })).toMatchObject({
        files: [["S100/1.pdf", "d", false]],
        drops: [sha("c")],
      });
  });

  it("keeps the order of a file's versions when ILIAS gives it a new id between them", () => {
    const replaced = new Map([["1", "2"]]);
    const first = entry("1", sha("b"), { ilias: sha("a") });
    const second = entry("1", sha("c"), { ilias: sha("a") });
    const third = entry("2", sha("d"), { path: first.path, ilias: sha("a") });
    const unnamed = [{ file: there(second), downloadedAt: 1 }];
    const before = underNewIds({ mine: mineBefore({}, [first, second]), unnamed }, replaced);
    const mine = mineBefore(before.mine, [third]);
    expect(mine).toEqual({ 2: { versions: [sha("b"), sha("c"), sha("d")], downloadedAt: 1 } });
    // Out of reach: the one that went up under the new id is the later one, whichever of the two the manifest names.
    const known = new Set([sha("b"), sha("c"), sha("d")]);
    const late = { server: [there(second)], unnamed: [{ file: there(third), downloadedAt: 1 }] };
    for (const input of [late, { server: [there(third)], unnamed: before.unnamed }])
      expect(keep({ ...input, known, replaced, mine })).toMatchObject({
        files: [["S100/1.pdf", "d", false]],
        drops: [sha("c")],
      });
  });

  it("knows an upload for this device's until it is settled, and forgets a deleted file's versions then", () => {
    const first = entry("1", sha("b"), { ilias: sha("a") });
    const second = entry("1", sha("c"), { ilias: sha("a") });
    const both = mineBefore({}, [first, second]);
    const known = new Set([sha("c")]);
    const open = [{ file: there(first), downloadedAt: 1 }];
    const settled = { entries: [second], known, deleted: new Map(), open };
    expect(mineAfter(both, settled)).toEqual(both);
    expect(mineAfter(both, { ...settled, open: [] })[1]?.versions).toEqual([sha("c")]);
    const gone = { ...settled, entries: [], deleted: new Map([["1", 1]]) };
    expect(mineAfter(both, gone)).toEqual({ 1: { versions: [sha("b")], downloadedAt: 1 } });
    expect(mineAfter(both, { ...gone, open: [] })).toEqual({});
    // What the student undid is no version of what they write next.
    expect(mineAfter(both, { ...settled, entries: [entry("1", sha("c"))] })).toEqual({});
  });

  it("tells every document whose bytes are up or on their way without the manifest naming it", () => {
    const entries = [entry("1", sha("a")), entry("2", sha("a")), entry("3", sha("b")), entry("4", sha("c"))];
    const up = new Set([sha("a"), sha("b")]);
    const server = [there(entry("1", sha("a"))), there(entry("3", sha("d")))];
    expect(notNamed(entries, server, up).map((one) => one.id)).toEqual(["2", "3"]);
  });

  it("keeps the notes when ILIAS's own file lies in their place again, of the same download", () => {
    const annotated = there(entry("1", sha("b"), { ilias: sha("a") }));
    const mine = { 1: { versions: [sha("b")], downloadedAt: 1 } };
    expect(keep({ server: [annotated], entries: [entry("1", sha("a"))], mine })).toMatchObject({
      files: [
        ["S100/1.pdf", "a", false],
        ["S100/1 (mit Notizen).pdf", "b", true],
      ],
      drops: [],
    });
  });

  it("starts an annotated file's versions anew with another download", () => {
    const later = entry("1", sha("c"), { ilias: sha("a"), downloadedAt: 9 });
    expect(mineBefore({ 1: { versions: [sha("b")], downloadedAt: 1 } }, [later, entry("2", sha("a"))])).toEqual({
      1: { versions: [sha("c")], downloadedAt: 9 },
    });
  });

  it("names nothing the server no longer holds", () => {
    expect(keep({ server: [there(entry("1", sha("a")))], gone: new Set([sha("a")]) }).files).toEqual([]);
  });

  it("remembers the annotated files that are up, and forgets none it can't read now", () => {
    const mine = { 1: { versions: [sha("b")], downloadedAt: 1 }, 2: { versions: [sha("d")], downloadedAt: 1 } };
    const entries = [
      entry("2", sha("a")),
      entry("3", sha("e"), { ilias: sha("a") }),
      entry("4", sha("f"), { ilias: "x" }),
    ];
    expect(
      mineAfter(mine, {
        entries,
        known: new Set([sha("a"), sha("e")]),
        deleted: new Map(),
        open: [],
      }),
    ).toEqual({
      1: mine[1],
      3: { versions: [sha("e")], downloadedAt: 1 },
    });
  });
});
