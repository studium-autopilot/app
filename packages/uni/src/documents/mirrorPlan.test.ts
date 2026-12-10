import { describe, expect, it } from "vitest";
import { MIRROR_MAX_BYTES, type MirrorEntry } from "./mirrorManifest";
import { manifestFor, planMirror } from "./mirrorPlan";

const sha = (c: string) => c.repeat(64);

function entry(id: string, hash: string, size: number, downloadedAt: number, path = `Documents/S100/${id}.pdf`): MirrorEntry {
  return {
    id, path, moduleCode: "S100", title: id, iliasUrl: null, changed: null, newPages: null, removed: false,
    synced: { sha256: hash, bytes: size, modifiedAt: null }, downloadedAt, sha256: hash, size, edited: false,
  };
}

describe("planMirror", () => {
  it("uploads what the server lacks, oldest download first, once per blob", () => {
    const entries = [entry("new", sha("b"), 10, 300), entry("old", sha("a"), 10, 100), entry("copy", sha("a"), 10, 200), entry("up", sha("c"), 10, 50)];
    const plan = planMirror({ entries, known: new Set([sha("c")]), budgetMs: 60_000 });
    expect(plan.uploads.map((e) => e.id)).toEqual(["old", "new"]);
    expect(plan.deletes).toEqual([]);
  });

  it("skips an upload that doesn't fit the budget and goes on with smaller ones", () => {
    const entries = [entry("big", sha("a"), 40_000_000, 1), entry("small", sha("b"), 1_000_000, 2)];
    expect(planMirror({ entries, known: new Set(), budgetMs: 10_000 }).uploads.map((e) => e.id)).toEqual(["small"]);
    expect(planMirror({ entries, known: new Set(), budgetMs: 0 }).uploads).toEqual([]);
  });

  it("deletes blobs it knows that no file names any more: a rename changes nothing", () => {
    const renamed = entry("1", sha("a"), 10, 1, "Documents/S100/Neuer Name.pdf");
    const plan = planMirror({ entries: [renamed], known: new Set([sha("a"), sha("d")]), budgetMs: 60_000 });
    expect(plan).toEqual({ uploads: [], deletes: [sha("d")] });
  });
});

describe("the mirror's limit on disk", () => {
  it("keeps a file the student's edits grew past the limit home, and its old blob goes", () => {
    const grown = { ...entry("1", sha("e"), 10, 1), size: MIRROR_MAX_BYTES + 1, edited: true };
    const plan = planMirror({ entries: [grown, entry("2", sha("b"), 10, 2)], known: new Set([sha("e")]), budgetMs: 3_600_000 });
    expect(plan).toEqual({ uploads: [expect.objectContaining({ id: "2" })], deletes: [sha("e")] });
    expect(JSON.parse(manifestFor([grown], new Set(), "w").text)).toMatchObject({ pending: 0, files: [] });
  });
});

describe("manifestFor", () => {
  it("names only files whose blob is up and counts the rest as pending", () => {
    const entries = [entry("1", sha("a"), 10, 1), entry("2", sha("b"), 10, 2)];
    const { text, named } = manifestFor(entries, new Set([sha("a")]), "w");
    expect(named).toBe(1);
    expect(JSON.parse(text)).toMatchObject({ pending: 1, files: [{ iliasId: "1" }] });
  });
});
