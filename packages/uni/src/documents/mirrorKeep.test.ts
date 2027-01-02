import { describe, expect, it } from "vitest";
import { keepOnServer, underNewIds } from "./mirrorKeep";
import { MIRROR_MAX_BYTES, type MirrorEntry } from "./mirrorManifest";
import { entry, keep, sha, there } from "./testingMirror";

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

  it("takes off what the student deleted without writing into it, and ILIAS's old version once the new one is up", () => {
    const server = [there(entry("1", sha("a"))), there(entry("2", sha("b")))];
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
      unnamed: [],
      deleted: new Set(),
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

  it("keeps notes whose file the student moved, renamed or deleted, whoever wrote them (bug: they went with the file)", () => {
    const server = [there(entry("1", sha("b"), { ilias: sha("a") }))];
    const deleted = new Set(["1"]);
    const kept = { files: [["S100/1.pdf", "b", false]], drops: [] };
    const mine = { 1: { versions: [sha("b")], downloadedAt: 1 } };
    expect(keep({ server, deleted })).toMatchObject(kept);
    expect(keep({ server, deleted, mine })).toMatchObject(kept);
    // Loaded again, both are there; put back as it was, it is one file.
    expect(keep({ server, entries: [entry("1", sha("a"), { downloadedAt: 9 })], mine })).toMatchObject({
      files: [
        ["S100/1.pdf", "a", false],
        ["S100/1 (mit Notizen).pdf", "b", true],
      ],
      drops: [],
    });
    expect(keep({ server, entries: [entry("1", sha("b"), { ilias: sha("a") })], mine })).toMatchObject(kept);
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
    expect(keep({ server: [there(old)], deleted: new Set(["2"]), replaced })).toMatchObject({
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

  it("names nothing the server no longer holds", () => {
    expect(keep({ server: [there(entry("1", sha("a")))], gone: new Set([sha("a")]) }).files).toEqual([]);
  });
});
