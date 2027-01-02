import { describe, expect, it } from "vitest";
import { MIRROR_MAX_BYTES, type MirrorEntry } from "./mirrorManifest";
import { planMirror } from "./mirrorPlan";

const sha = (c: string) => c.repeat(64);
const entry = (id: string, hash: string, size: number, downloadedAt: number): MirrorEntry => ({
  id,
  path: `Documents/S100/${id}.pdf`,
  moduleCode: "S100",
  title: id,
  iliasUrl: null,
  changed: null,
  newPages: null,
  removed: false,
  synced: { sha256: hash, bytes: size, modifiedAt: null },
  downloadedAt,
  sha256: hash,
  size,
  edited: false,
});

describe("planMirror", () => {
  it("dedupes uploads oldest-first, enforces budget and 50 MB limit", () => {
    const entries = [
      entry("new", sha("b"), 10, 300),
      entry("old", sha("a"), 10, 100),
      entry("copy", sha("a"), 10, 200),
    ];
    expect(planMirror({ entries, known: new Set([sha("d")]), budgetMs: 60_000 })).toEqual([entries[1], entries[0]]);
    expect(
      planMirror({
        entries: [entry("big", sha("a"), 40_000_000, 1), entry("small", sha("b"), 1_000_000, 2)],
        known: new Set(),
        budgetMs: 10_000,
      }).map((e) => e.id),
    ).toEqual(["small"]);
    const grown = { ...entry("1", sha("e"), 10, 1), size: MIRROR_MAX_BYTES + 1, edited: true };
    expect(planMirror({ entries: [grown], known: new Set([sha("e")]), budgetMs: 3_600_000 })).toEqual([]);
  });
});
