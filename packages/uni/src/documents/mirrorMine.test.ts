import { describe, expect, it } from "vitest";
import { mineAfter, mineBefore, notNamed, underNewIds, type MirrorKeepInput } from "./mirrorKeep";
import { entry, keep, sha, there } from "./testingMirror";

describe("the versions this device put on the student's server", () => {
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

  it("keeps every version with notes when ILIAS's new one went up after them and the file is out of reach", () => {
    const [first, second] = [entry("1", sha("b"), { ilias: sha("a") }), entry("1", sha("c"), { ilias: sha("a") })];
    const unnamed = [
      { file: there(second), downloadedAt: 1 },
      { file: there(entry("1", sha("d"))), downloadedAt: 9 },
    ];
    const known = new Set([sha("b"), sha("c"), sha("d")]);
    expect(keep({ server: [there(first)], unnamed, known, mine: mineBefore({}, [first, second]) })).toMatchObject({
      files: [
        ["S100/1.pdf", "b", true],
        ["S100/1 (mit Notizen).pdf", "c", true],
        ["S100/1 (2).pdf", "d", false],
      ],
      drops: [],
    });
    // The download the notes were written into went up late: it is no later version of theirs.
    const bare = [{ file: there(entry("1", sha("a"))), downloadedAt: 1 }];
    const late = { server: [there(second)], unnamed: bare, known: new Set([sha("a"), sha("c")]) };
    expect(keep({ ...late, mine: mineBefore({}, [second]) })).toMatchObject({
      files: [["S100/1.pdf", "c", false]],
      drops: [sha("a")],
    });
  });

  it("keeps the last notes when the student took them out again and no manifest named either", () => {
    const [first, second] = [entry("1", sha("b"), { ilias: sha("a") }), entry("1", sha("c"), { ilias: sha("a") })];
    const unnamed = [second, entry("1", sha("a"))].map((one) => ({ file: there(one), downloadedAt: 1 }));
    const known = new Set([sha("a"), sha("b"), sha("c")]);
    expect(keep({ server: [there(first)], unnamed, known, mine: mineBefore({}, [first, second]) })).toMatchObject({
      files: [["S100/1.pdf", "c", false]],
      drops: [sha("a"), sha("b")],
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

  it("starts an annotated file's versions anew with another download", () => {
    const later = entry("1", sha("c"), { ilias: sha("a"), downloadedAt: 9 });
    expect(mineBefore({ 1: { versions: [sha("b")], downloadedAt: 1 } }, [later, entry("2", sha("a"))])).toEqual({
      1: { versions: [sha("c")], downloadedAt: 9 },
    });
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
