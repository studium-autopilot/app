import { describe, expect, it } from "vitest";
import { seededUnit } from "../hash";
import { compareRows, latestStamp, mergeRows, rowId, rowsToApply, type SyncRow } from "./rows";

function randomRows(seed: string, count: number): SyncRow[] {
  const pick = (part: string, n: number) => Math.floor(seededUnit(`${seed}:${part}`) * n);
  return Array.from({ length: count }, (_, i): SyncRow => ({
    kind: ["module", "todo", "tick"][pick(`k${i}`, 3)]!,
    key: `k${pick(`key${i}`, 4)}`,
    value: JSON.stringify({ v: pick(`v${i}`, 3) }),
    t: 1000 + pick(`t${i}`, 5),
    device: ["dA", "dB", "dC"][pick(`d${i}`, 3)]!,
    deleted: pick(`x${i}`, 4) === 0,
    ...(pick(`o${i}`, 3) === 0 ? { origin: "assistant", effectiveAt: 998 + pick(`e${i}`, 5) } : {}),
  }));
}
const sorted = (m: Map<string, SyncRow>) => [...m.entries()].sort(([a], [b]) => (a < b ? -1 : 1));

describe("row merge", () => {
  it("is commutative, associative, idempotent and converges across devices", () => {
    for (let i = 0; i < 20; i++) {
      const [a, b, c] = ["a", "b", "c"].map((s) => randomRows(`c${i}${s}`, 10)) as [SyncRow[], SyncRow[], SyncRow[]];
      expect(sorted(mergeRows(a, b))).toEqual(sorted(mergeRows(b, a)));
      expect(sorted(mergeRows([...mergeRows(a, b).values()], c))).toEqual(
        sorted(mergeRows(a, [...mergeRows(b, c).values()])),
      );
      expect(sorted(mergeRows(a, a))).toEqual(sorted(mergeRows(a)));
    }
  });

  it("breaks ties deterministically, respects tombstones and assistant effectiveAt, and preserves unknown kinds", () => {
    const row = (patch: Partial<SyncRow>): SyncRow => ({
      kind: "todo",
      key: "1",
      value: '{"text":"a"}',
      t: 100,
      device: "dA",
      deleted: false,
      ...patch,
    });
    const a = row({ device: "dA", value: '{"v":1}' });
    const b = row({ device: "dB", value: '{"v":2}' });
    expect(mergeRows([a], [b]).get(rowId(a))).toEqual(b);
    expect(mergeRows([b], [a]).get(rowId(a))).toEqual(b);
    expect(mergeRows([row({ t: 100 })], [row({ t: 200, deleted: true })]).get(rowId(a))?.deleted).toBe(true);

    const change = row({ t: 300, device: "dA", origin: "assistant", effectiveAt: 100, value: '{"v":"ai"}' });
    const edit = row({ t: 200, device: "dB", value: '{"v":"student"}' });
    expect(mergeRows([change], [edit]).get(rowId(edit))).toEqual(edit);
    expect(mergeRows([row({ t: 90, device: "dB" })], [change]).get(rowId(edit))).toEqual(change);

    const unknown = row({ kind: "examPlan", key: "B110", value: '{"future":true}' });
    expect(rowsToApply(new Map(), [unknown])).toEqual([unknown]);
    expect(compareRows(row({ deleted: true }), row({}))).toBeGreaterThan(0);
    expect(latestStamp([row({ t: 5 }), row({ t: 9 })])).toBe(9);
  });
});
