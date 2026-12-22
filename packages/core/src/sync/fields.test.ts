import { describe, expect, it } from "vitest";
import { seededUnit } from "../hash";
import { fieldVersions, writeFields } from "./fields";
import { mergeRows, rowId, rowsToApply, type SyncRow } from "./rows";

const FIELDS = ["firstName", "onboarded", "studyStart", "targetGrade", "zNewer"];
const valueOf = (field: string, n: number) => (field === "onboarded" ? n === 0 : n);

function writeAt(seed: string, t: number, device: string): SyncRow {
  const pick = (part: string, n: number) => Math.floor(seededUnit(`${seed}:${t}:${device}:${part}`) * n);
  if (pick("form", 3) === 0) {
    const value = Object.fromEntries(
      FIELDS.filter((f) => pick(f, 2) === 0).map((f) => [f, valueOf(f, pick(`${f}v`, 3))]),
    );
    return { kind: "profile", key: "profile", value: JSON.stringify(value), t, device, deleted: pick("x", 6) === 0 };
  }
  const fields = Object.fromEntries(
    FIELDS.filter((f) => pick(f, 2) === 0).map((f) => [
      f,
      pick(`${f}c`, 4) === 0 ? undefined : valueOf(f, pick(`${f}v`, 3)),
    ]),
  );
  return writeFields(null, "profile", "profile", fields, { t, device });
}

function randomProfiles(seed: string, set: string, count: number): SyncRow[] {
  const pick = (part: string, n: number) => Math.floor(seededUnit(`${seed}:${set}:${part}`) * n);
  const write = (part: string) =>
    writeAt(seed, [1, 2, 3, 1000, 1001, 1002][pick(`t${part}`, 6)]!, ["dA", "dB", "dC"][pick(`d${part}`, 3)]!);
  return Array.from(
    { length: count },
    (_, i): SyncRow =>
      [...mergeRows(Array.from({ length: 1 + pick(`n${i}`, 3) }, (_, w) => write(`${i}.${w}`))).values()][0]!,
  );
}

describe("field merge", () => {
  it("is commutative, associative, idempotent and converges across devices", () => {
    for (let i = 0; i < 20; i++) {
      const seed = `case${i}`;
      const [a, b, c] = ["a", "b", "c"].map((s) => randomProfiles(seed, s, 4)) as [SyncRow[], SyncRow[], SyncRow[]];
      expect(mergeRows(a, b)).toEqual(mergeRows(b, a));
      expect(mergeRows([...mergeRows(a, b).values()], c)).toEqual(mergeRows(a, [...mergeRows(b, c).values()]));
      const once = mergeRows(a);
      expect(mergeRows([...once.values()], a)).toEqual(once);
      const mine = mergeRows(a);
      const theirs = mergeRows(b);
      for (const row of rowsToApply(mine, [...theirs.values()])) mine.set(rowId(row), row);
      expect(rowsToApply(mine, [...theirs.values()])).toEqual([]);
    }
  });

  it("handles provisional first-start stamps, student edits over clock-ahead writes, unknown fields, clears, one-way onboarded, and tombstones", () => {
    const profile = (row: SyncRow | undefined) => JSON.parse(row?.value ?? "{}") as Record<string, unknown>;
    const merged = (...rows: SyncRow[]) => profile(mergeRows(rows).get(rowId(rows[0]!)));
    const write = (held: SyncRow | null, fields: Record<string, unknown>, t: number, device: string) =>
      writeFields(held, "profile", "profile", fields, { t, device });

    const ipad = write(
      write(null, { studyStart: "WS 2026/27", onboarded: true }, 1, "dPad"),
      { targetGrade: 2 },
      2_000,
      "dPad",
    );
    const phone = write(
      null,
      { studyStart: "WS 2025/26", firstName: "Alex", targetGrade: 1.5, onboarded: true },
      1_000,
      "dPhone",
    );
    expect(merged(ipad, phone)).toMatchObject({
      studyStart: "WS 2025/26",
      firstName: "Alex",
      targetGrade: 2,
      onboarded: true,
    });

    const ahead = write(null, { targetGrade: 1.5, firstName: "Alex" }, 5_000, "dPad");
    const edited = writeFields(ahead, "profile", "profile", { targetGrade: 2 }, { t: 1_000, device: "dPhone" }, true);
    expect([merged(edited, ahead).targetGrade, merged(ahead, edited).targetGrade]).toEqual([2, 2]);
    expect(fieldVersions(edited).fields.find((f) => f.field === "targetGrade")).toMatchObject({
      t: 5_001,
      device: "dPhone",
    });

    expect(merged(write(null, { targetGrade: 2 }, 200, "dOld"), write(null, { zNewer: 1 }, 100, "dNew"))).toMatchObject(
      { zNewer: 1, targetGrade: 2 },
    );
    expect(
      "targetGrade" in
        merged(write(null, { targetGrade: 1.5 }, 100, "dA"), write(null, { targetGrade: undefined }, 200, "dB")),
    ).toBe(false);
    expect(
      merged(write(null, { onboarded: true }, 3, "dPad"), {
        kind: "profile",
        key: "profile",
        value: "{}",
        t: 5_000,
        device: "dPhone",
        deleted: true,
      }).onboarded,
    ).toBe(true);
    expect(
      merged(write(null, { firstName: "Alex" }, 100, "dA"), {
        kind: "profile",
        key: "profile",
        value: "{}",
        t: 200,
        device: "dB",
        deleted: true,
      }),
    ).toEqual({ "~": { "*": [200, "dB"] } });

    // An older bundle's unfinished whole-row profile (`onboarded: false`, no `~`) at a real timestamp never beats provisional
    // field-form first-start answers (`t > 1`), regardless of merge order.
    const olderUnfinished: SyncRow = {
      kind: "profile",
      key: "profile",
      value: JSON.stringify({
        programme: "ecoba-po2023",
        studyStart: null,
        track: "open",
        leaveSemesters: [],
        onboarded: false,
      }),
      t: 1_765_000_000_000,
      device: "dOld",
      deleted: false,
    };
    const localProvisional = write(null, { programme: "msc-economics-po2023" }, 500_000_000, "dOld");
    expect(merged(localProvisional, olderUnfinished).programme).toBe("msc-economics-po2023");
    expect(merged(olderUnfinished, localProvisional).programme).toBe("msc-economics-po2023");
  });

  it("remains strictly associative, commutative and idempotent across conflicting whole-row profiles and unfinished profiles", () => {
    const row = (value: Record<string, unknown>, t: number): SyncRow => ({
      kind: "profile",
      key: "profile",
      value: JSON.stringify(value),
      t,
      device: "a",
      deleted: false,
    });
    const A = row({ programme: "A" }, 1);
    const B = row({ firstName: "X", programme: "B" }, 1);
    const C = row({ onboarded: false, programme: "A" }, 2);

    const merge = (x: SyncRow, y: SyncRow) => mergeRows([x], [y]).get(rowId(A))!;
    const left = merge(merge(A, B), C);
    const right = merge(A, merge(B, C));
    expect(left).toEqual(right);

    for (const [x, y, z] of [
      [A, B, C],
      [A, C, B],
      [B, A, C],
      [B, C, A],
      [C, A, B],
      [C, B, A],
    ] as const) {
      expect(merge(merge(x, y), z)).toEqual(left);
      expect(merge(x, merge(y, z))).toEqual(left);
    }
    expect(merge(left, left)).toEqual(left);
    expect(merge(A, A)).toEqual(A);
  });
});
