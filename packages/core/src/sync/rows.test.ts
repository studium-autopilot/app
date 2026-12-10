import { describe, expect, it } from "vitest";
import { seededUnit } from "../hash";
import { compareRows, latestStamp, mergeRows, rowId, rowsToApply, type SyncRow } from "./rows";

/** Random rows over few keys, devices and times, so collisions (same key, same time, same device) are common. */
function randomRows(seed: string, count: number): SyncRow[] {
  const pick = (part: string, n: number) => Math.floor(seededUnit(`${seed}:${part}`) * n);
  return Array.from({ length: count }, (_, i): SyncRow => ({
    kind: ["module", "todo", "tick"][pick(`k${i}`, 3)]!,
    key: `k${pick(`key${i}`, 4)}`,
    value: JSON.stringify({ v: pick(`v${i}`, 3) }),
    t: 1000 + pick(`t${i}`, 5),
    device: ["dA", "dB", "dC"][pick(`d${i}`, 3)]!,
    deleted: pick(`x${i}`, 4) === 0,
    // Some values count from before their stamp (an assistant's change from when it was sent).
    ...(pick(`o${i}`, 3) === 0 ? { origin: "assistant", effectiveAt: 998 + pick(`e${i}`, 5) } : {}),
  }));
}

const sorted = (merged: Map<string, SyncRow>) => [...merged.entries()].sort(([a], [b]) => (a < b ? -1 : 1));
const CASES = Array.from({ length: 300 }, (_, i) => `case${i}`);

describe("row merge (property tests over 300 random cases)", () => {
  it("is commutative: the order of the sets doesn't matter", () => {
    for (const seed of CASES) {
      const a = randomRows(`${seed}a`, 12);
      const b = randomRows(`${seed}b`, 12);
      expect(sorted(mergeRows(a, b))).toEqual(sorted(mergeRows(b, a)));
      // Nor the order of rows within one set.
      expect(sorted(mergeRows([...a, ...b]))).toEqual(sorted(mergeRows([...b, ...a].reverse())));
    }
  });

  it("is associative: merging in steps gives what merging at once does", () => {
    for (const seed of CASES) {
      const [a, b, c] = ["a", "b", "c"].map((s) => randomRows(`${seed}${s}`, 10)) as [SyncRow[], SyncRow[], SyncRow[]];
      const left = mergeRows([...mergeRows(a, b).values()], c);
      const right = mergeRows(a, [...mergeRows(b, c).values()]);
      expect(sorted(left)).toEqual(sorted(right));
      expect(sorted(left)).toEqual(sorted(mergeRows(a, b, c)));
    }
  });

  it("is idempotent: merging a set again changes nothing", () => {
    for (const seed of CASES) {
      const a = randomRows(seed, 15);
      const once = mergeRows(a);
      expect(sorted(mergeRows([...once.values()], a))).toEqual(sorted(once));
      expect(sorted(mergeRows(a, a))).toEqual(sorted(once));
    }
  });

  it("applying another device's winners leaves both devices with the same rows", () => {
    for (const seed of CASES) {
      const mine = mergeRows(randomRows(`${seed}m`, 12));
      const theirs = mergeRows(randomRows(`${seed}t`, 12));
      const after = new Map(mine);
      for (const row of rowsToApply(mine, [...theirs.values()])) after.set(rowId(row), row);
      const theirsAfter = new Map(theirs);
      for (const row of rowsToApply(theirs, [...mine.values()])) theirsAfter.set(rowId(row), row);
      expect(sorted(after)).toEqual(sorted(theirsAfter));
      expect(sorted(after)).toEqual(sorted(mergeRows([...mine.values()], [...theirs.values()])));
      // A second application finds nothing new.
      expect(rowsToApply(after, [...theirs.values()])).toEqual([]);
    }
  });
});

describe("which version wins", () => {
  const row = (patch: Partial<SyncRow>): SyncRow => ({ kind: "todo", key: "1", value: '{"text":"a"}', t: 100, device: "dA", deleted: false, ...patch });

  it("takes the later stamp, whichever device wrote it", () => {
    expect(mergeRows([row({ t: 101, device: "dA" })], [row({ t: 100, device: "dZ" })]).get(rowId(row({})))?.device).toBe("dA");
  });

  it("breaks a tie of times by the device id, the same way on every device", () => {
    const a = row({ device: "dA", value: '{"text":"from A"}' });
    const b = row({ device: "dB", value: '{"text":"from B"}' });
    expect(mergeRows([a], [b]).get(rowId(a))).toEqual(b);
    expect(mergeRows([b], [a]).get(rowId(a))).toEqual(b);
  });

  it("keeps a tombstone over an older live row and a newer live row over a tombstone", () => {
    const live = row({ t: 100 });
    const gone = row({ t: 200, deleted: true });
    expect(mergeRows([live], [gone]).get(rowId(live))?.deleted).toBe(true);
    const back = row({ t: 300, value: '{"text":"again"}' });
    expect(mergeRows([gone], [back], [live]).get(rowId(live))).toEqual(back);
  });

  it("gives an assistant's change way to the student's edit made after it was sent, whatever the two stamps", () => {
    // Sent at 100, applied on one device at 300; the student edited the row on another device at 200.
    const change = row({ t: 300, device: "dA", origin: "assistant", effectiveAt: 100, value: '{"text":"assistant"}' });
    const edit = row({ t: 200, device: "dB", value: '{"text":"student"}' });
    expect(mergeRows([change], [edit]).get(rowId(edit))).toEqual(edit);
    expect(mergeRows([edit], [change]).get(rowId(edit))).toEqual(edit);
    // Edited before the change was sent: the change wins, as it does where it is applied.
    const older = row({ t: 90, device: "dB", value: '{"text":"older"}' });
    expect(mergeRows([older], [change]).get(rowId(edit))).toEqual(change);
    // A deletion counts from its own stamp.
    expect(mergeRows([change], [row({ t: 150, device: "dB", deleted: true })]).get(rowId(edit))?.deleted).toBe(true);
  });

  it("keeps rows of kinds it doesn't know, unchanged", () => {
    const unknown = row({ kind: "examPlan", key: "B110", value: '{"future":true,"fields":[1,2]}' });
    expect(rowsToApply(new Map(), [unknown])).toEqual([unknown]);
  });

  it("orders equal stamps of one device by tombstone, then value, so damaged files still converge", () => {
    expect(compareRows(row({ deleted: true }), row({}))).toBeGreaterThan(0);
    expect(compareRows(row({ value: '"b"' }), row({ value: '"a"' }))).toBeGreaterThan(0);
    expect(compareRows(row({}), row({}))).toBe(0);
  });

  it("reports the latest stamp of the rows", () => {
    expect(latestStamp([row({ t: 5 }), row({ t: 9 }), row({ t: 7 })])).toBe(9);
    expect(latestStamp([])).toBe(0);
  });
});
