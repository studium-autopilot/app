import { describe, expect, it } from "vitest";
import { understoodChanges, understoodGroup, understoodWrites, type TickWrite, type UnderstoodChapter } from "./understood";

const K = (id: string) => `E101:WS 2026/27:${id}`;
const chapters: UnderstoodChapter[] = [
  { key: K("3"), parts: [{ key: K("3/3.1") }, { key: K("3/3.2") }, { key: K("3/3.3") }] },
  { key: K("4"), parts: [] },
];
const ticks = (...ids: string[]) => new Set(ids.map(K));
const writes = (...pairs: [string, boolean][]): TickWrite[] => pairs.map(([id, done]) => ({ key: K(id), done }));
const written = (stored: ReadonlySet<string>, key: string, done: boolean) => {
  const result = understoodWrites(chapters, stored, K(key), done);
  return result.kind === "writes" ? result.writes : result;
};

describe("understoodGroup", () => {
  const group = (stored: ReadonlySet<string>, key: string, done: boolean) => {
    const result = understoodGroup(chapters, stored, K(key), done);
    return result.kind === "writes" ? result.writes : result;
  };
  it("is every key a tick decides, changed or not", () => {
    // A chapter tick decides the chapter alone; its sub-chapters keep their own ticks.
    expect(group(ticks("3"), "3", true)).toEqual(writes(["3", true]));
    // A chapter untick decides all of it, also what is already unticked.
    expect(group(ticks(), "3", false)).toEqual(writes(["3", false], ["3/3.1", false], ["3/3.2", false], ["3/3.3", false]));
    // A sub-chapter untick of a chapter ticked whole decides the chapter and its sub-chapters; else the sub-chapter alone.
    expect(group(ticks("3"), "3/3.2", false)).toEqual(writes(["3", false], ["3/3.1", true], ["3/3.3", true], ["3/3.2", false]));
    expect(group(ticks(), "3/3.2", false)).toEqual(writes(["3/3.2", false]));
    expect(group(ticks("3/3.2"), "3/3.2", true)).toEqual(writes(["3/3.2", true]));
    expect(group(ticks(), "9", true)).toEqual({ kind: "unknown-key" });
  });
});

/**
 * The chapter sheet's rules as they were in `ChapterSheet.tsx` (`setChapter`, `setPart`), over the chapter as the sheet sees it:
 * a sub-chapter's `done` is its own tick or its chapter's. Each call wrote one stored row.
 */
function sheet(stored: Set<string>, key: string, done: boolean): void {
  const set = (k: string, value: boolean) => (value ? stored.add(k) : stored.delete(k));
  const chapter = chapters.find((c) => c.key === key || c.parts.some((p) => p.key === key))!;
  const ticked = stored.has(chapter.key);
  const parts = chapter.parts.map((p) => ({ key: p.key, done: ticked || stored.has(p.key) }));
  if (chapter.key === key) {
    set(chapter.key, done);
    if (!done) for (const part of parts) if (part.done) set(part.key, false);
    return;
  }
  if (!done && ticked) {
    set(chapter.key, false);
    for (const part of parts) if (part.key !== key) set(part.key, true);
  }
  set(key, done);
}

describe("understoodWrites", () => {
  it("ticks a chapter as a whole and leaves its sub-chapters' own ticks", () => {
    expect(written(ticks("3/3.1"), "3", true)).toEqual(writes(["3", true]));
  });

  it("unticks a chapter with each sub-chapter ticked on its own, so nothing of it counts", () => {
    expect(written(ticks("3", "3/3.2"), "3", false)).toEqual(writes(["3", false], ["3/3.2", false]));
    expect(written(ticks("3/3.1", "3/3.3"), "3", false)).toEqual(writes(["3/3.1", false], ["3/3.3", false]));
  });

  it("unticking one sub-chapter of a chapter ticked as a whole unticks the chapter and ticks the others", () => {
    expect(written(ticks("3"), "3/3.2", false)).toEqual(writes(["3", false], ["3/3.1", true], ["3/3.3", true]));
    expect(written(ticks("3", "3/3.1", "3/3.2"), "3/3.2", false)).toEqual(writes(["3", false], ["3/3.3", true], ["3/3.2", false]));
  });

  it("ticks or unticks any other sub-chapter alone, and writes nothing that is so already", () => {
    expect(written(ticks(), "3/3.1", true)).toEqual(writes(["3/3.1", true]));
    expect(written(ticks("3/3.1"), "3/3.1", false)).toEqual(writes(["3/3.1", false]));
    expect(written(ticks("3"), "3/3.1", true)).toEqual(writes(["3/3.1", true]));
    expect(written(ticks("4"), "4", true)).toEqual([]);
    expect(written(ticks(), "4", false)).toEqual([]);
  });

  it("says so for a key of no chapter here", () => {
    expect(written(ticks(), "5", true)).toEqual({ kind: "unknown-key" });
    expect(written(ticks(), "3/3.9", false)).toEqual({ kind: "unknown-key" });
  });

  it("leaves the same ticks as the chapter sheet did, from every state, for every row and direction", () => {
    const keys = [K("3"), K("3/3.1"), K("3/3.2"), K("3/3.3"), K("4")];
    for (let state = 0; state < 1 << keys.length; state++) {
      const start = new Set(keys.filter((_, i) => state & (1 << i)));
      for (const key of keys) {
        for (const done of [true, false]) {
          const before = new Set(start);
          sheet(before, key, done);
          const after = new Set(start);
          const result = understoodWrites(chapters, start, key, done);
          if (result.kind !== "writes") throw new Error(key);
          for (const write of result.writes) {
            if (write.done) after.add(write.key);
            else after.delete(write.key);
          }
          expect([...after].sort(), `${[...start].join()} ${key} ${done}`).toEqual([...before].sort());
        }
      }
    }
  });
});

describe("understoodChanges", () => {
  it("applies chapters before sub-chapters, so a chapter and one of its sub-chapters both say what they mean", () => {
    const allButOne = understoodChanges(chapters, ticks(), writes(["3/3.1", false], ["3", true]));
    expect(allButOne).toEqual({ writes: writes(["3/3.2", true], ["3/3.3", true]), unknown: [] });
    const onlyOne = understoodChanges(chapters, ticks("3"), writes(["3/3.1", true], ["3", false]));
    expect(onlyOne).toEqual({ writes: writes(["3", false], ["3/3.1", true]), unknown: [] });
  });

  it("returns each key once with its last value, none that ends as it began, and the keys it doesn't know", () => {
    const result = understoodChanges(chapters, ticks("4"), writes(["4", false], ["9", true], ["3/3.2", true], ["3/3.2", false], ["4", true]));
    expect(result).toEqual({ writes: [], unknown: [K("9")] });
    expect(understoodChanges(chapters, ticks("3"), writes(["3/3.1", false], ["3/3.2", false]))).toEqual({
      writes: writes(["3", false], ["3/3.3", true]),
      unknown: [],
    });
  });
});
