import { describe, expect, it } from "vitest";
import { seededUnit } from "../hash";
import { fieldVersions, writeFields } from "./fields";
import { mergeRows, rowId, rowsToApply, type SyncRow } from "./rows";

/** `zNewer` stands for a field only a newer app writes; `onboarded` is one-way. Small times are provisional stamps (a first start). */
const FIELDS = ["firstName", "onboarded", "studyStart", "targetGrade", "zNewer"];

/** A field's value in a random write: `onboarded` true or false, the others one of three numbers. */
const valueOf = (field: string, n: number) => (field === "onboarded" ? n === 0 : n);

/**
 * One write of the profile per stamp, the same in every set of a case, as one device never stamps two writes with one time: the
 * whole-row form an older app writes (now and then a tombstone), or the field form, which sets some fields and clears others.
 * Small times are provisional stamps (a first start).
 */
function writeAt(seed: string, t: number, device: string): SyncRow {
  const pick = (part: string, n: number) => Math.floor(seededUnit(`${seed}:${t}:${device}:${part}`) * n);
  if (pick("form", 3) === 0) {
    const value = Object.fromEntries(FIELDS.filter((f) => pick(f, 2) === 0).map((f) => [f, valueOf(f, pick(`${f}v`, 3))]));
    return { kind: "profile", key: "profile", value: JSON.stringify(value), t, device, deleted: pick("x", 6) === 0 };
  }
  const fields = Object.fromEntries(FIELDS.filter((f) => pick(f, 2) === 0).map((f) => [f, pick(`${f}c`, 4) === 0 ? undefined : valueOf(f, pick(`${f}v`, 3))]));
  return writeFields(null, "profile", "profile", fields, { t, device });
}

/** Versions of one profile row as devices hold them: single writes, and rows that merged a few writes before. */
function randomProfiles(seed: string, set: string, count: number): SyncRow[] {
  const pick = (part: string, n: number) => Math.floor(seededUnit(`${seed}:${set}:${part}`) * n);
  const write = (part: string) => writeAt(seed, [1, 2, 3, 1000, 1001, 1002][pick(`t${part}`, 6)]!, ["dA", "dB", "dC"][pick(`d${part}`, 3)]!);
  return Array.from({ length: count }, (_, i): SyncRow => {
    const writes = Array.from({ length: 1 + pick(`n${i}`, 3) }, (_, w) => write(`${i}.${w}`));
    return [...mergeRows(writes).values()][0]!;
  });
}

/** What a merged row says, field by field: two rows that say the same are the same row. */
const meaning = (merged: Map<string, SyncRow>) => {
  const row = merged.get(rowId({ kind: "profile", key: "profile" }));
  return row ? { t: row.t, device: row.device, ...fieldVersions(row) } : null;
};

const CASES = Array.from({ length: 300 }, (_, i) => `case${i}`);

describe("field merge (property tests over 300 random cases)", () => {
  it("is commutative, also within one set", () => {
    for (const seed of CASES) {
      const [a, b] = [randomProfiles(seed, "a", 6), randomProfiles(seed, "b", 6)];
      expect(mergeRows(a, b)).toEqual(mergeRows(b, a));
      expect(mergeRows([...a, ...b])).toEqual(mergeRows([...b, ...a].reverse()));
    }
  });

  it("is associative: merging in steps gives what merging at once does", () => {
    for (const seed of CASES) {
      const [a, b, c] = ["a", "b", "c"].map((s) => randomProfiles(seed, s, 4)) as [SyncRow[], SyncRow[], SyncRow[]];
      const left = mergeRows([...mergeRows(a, b).values()], c);
      const right = mergeRows(a, [...mergeRows(b, c).values()]);
      expect(meaning(left)).toEqual(meaning(right));
      expect(left).toEqual(right);
    }
  });

  it("is idempotent: merging a set again changes nothing", () => {
    for (const seed of CASES) {
      const a = randomProfiles(seed, "a", 8);
      const once = mergeRows(a);
      expect(mergeRows([...once.values()], a)).toEqual(mergeRows(a, a));
      expect(meaning(mergeRows(a, a))).toEqual(meaning(once));
    }
  });

  it("applying another device's rows leaves both devices with the same row, and a second application finds nothing", () => {
    for (const seed of CASES) {
      const mine = mergeRows(randomProfiles(seed, "m", 5));
      const theirs = mergeRows(randomProfiles(seed, "t", 5));
      const after = new Map(mine);
      for (const row of rowsToApply(mine, [...theirs.values()])) after.set(rowId(row), row);
      const theirsAfter = new Map(theirs);
      for (const row of rowsToApply(theirs, [...mine.values()])) theirsAfter.set(rowId(row), row);
      expect(meaning(after)).toEqual(meaning(theirsAfter));
      expect(rowsToApply(after, [...theirs.values()])).toEqual([]);
    }
  });
});

describe("which field wins", () => {
  const profile = (row: SyncRow | undefined) => JSON.parse(row?.value ?? "{}") as Record<string, unknown>;
  const merged = (...rows: SyncRow[]) => profile(mergeRows(rows).get(rowId(rows[0]!)));
  const write = (held: SyncRow | null, fields: Record<string, unknown>, t: number, device: string) =>
    writeFields(held, "profile", "profile", fields, { t, device });

  it("keeps the other device's fields where an edit after a first start changed one field", () => {
    // The iPad's first start (provisional stamps), then its Zielnote edited for real; the phone's profile from long ago.
    const firstStart = write(null, { studyStart: "WS 2026/27", track: "open", onboarded: true }, 1, "dPad");
    const ipad = write(firstStart, { targetGrade: 2 }, 2_000, "dPad");
    const phone = write(null, { studyStart: "WS 2025/26", track: "economics", firstName: "Alex", targetGrade: 1.5, onboarded: true }, 1_000, "dPhone");
    expect(merged(ipad, phone)).toMatchObject({ studyStart: "WS 2025/26", track: "economics", firstName: "Alex", targetGrade: 2, onboarded: true });
  });

  it("lets the student's edit win over a field a device whose clock runs ahead wrote, on every device, with the row's stamp as given", () => {
    const ahead = write(null, { targetGrade: 1.5, firstName: "Alex" }, 5_000, "dPad");
    // A whole row from before, which cleared every field it didn't name at its stamp.
    const whole = { kind: "profile", key: "profile", value: '{"studyStart":"WS 2025/26"}', t: 6_000, device: "dPad", deleted: false };
    for (const held of [ahead, mergeRows([ahead, whole]).get(rowId(ahead))!]) {
      const edited = writeFields(held, "profile", "profile", { targetGrade: 2 }, { t: 1_000, device: "dPhone" }, true);
      expect([merged(edited, held).targetGrade, merged(held, edited).targetGrade, edited.t, edited.device]).toEqual([2, 2, held.t, "dPad"]);
      expect(fieldVersions(edited).fields.find((f) => f.field === "targetGrade")).toMatchObject({ t: held === ahead ? 5_001 : 6_001, device: "dPhone" });
      // Only the field it names.
      expect(merged(edited, held).firstName).toBe(held === ahead ? "Alex" : undefined);
      // Without `edit` (a merge, a first start's answer) the later field stays.
      expect(profile(writeFields(held, "profile", "profile", { targetGrade: 2 }, { t: 1_000, device: "dPhone" })).targetGrade).toBe(held === ahead ? 1.5 : undefined);
    }
  });

  it("gives a first start's answer way to a field another device wrote for real, also in the write itself", () => {
    const phone = write(null, { firstName: "Alex" }, 1_000, "dPhone");
    expect(profile(write(phone, { firstName: "A." }, 3, "dPad")).firstName).toBe("Alex");
  });

  it("takes a whole-row version as each of its fields written at its stamp and every other one cleared then", () => {
    const fields = write(null, { firstName: "Alex", targetGrade: 1.5 }, 100, "dA");
    const older = { kind: "profile", key: "profile", value: '{"studyStart":"WS 2025/26"}', t: 200, device: "dB", deleted: false };
    expect(merged(fields, older)).toEqual({ studyStart: "WS 2025/26", "~": { "*": [200, "dB"], studyStart: [200, "dB"] } });
    // A field written after it stays.
    const later = write(fields, { firstName: "Kim" }, 300, "dA");
    expect(merged(later, older)).toMatchObject({ studyStart: "WS 2025/26", firstName: "Kim" });
    expect(merged(later, older).targetGrade).toBeUndefined();
  });

  it("passes on a field only a newer app knows, by its own stamp, though this device wrote the row later", () => {
    const newer = write(null, { zNewer: { a: 1 }, firstName: "Alex" }, 100, "dNew");
    const mine = write(null, { targetGrade: 2 }, 200, "dOld");
    expect(merged(mine, newer)).toMatchObject({ zNewer: { a: 1 }, firstName: "Alex", targetGrade: 2 });
  });

  it("clears a field whose clearing is later than its value, and writes it again after that", () => {
    const set = write(null, { targetGrade: 1.5 }, 100, "dA");
    const cleared = write(null, { targetGrade: undefined }, 200, "dB");
    expect("targetGrade" in merged(set, cleared)).toBe(false);
    expect(merged(cleared, write(null, { targetGrade: 3 }, 300, "dA")).targetGrade).toBe(3);
  });

  it("keeps a first start done whatever the stamps of the versions that say otherwise, whole rows of an older app too", () => {
    // An older app's first start, begun and stamped for real, against one finished with provisional stamps: the real stamp wins
    // every other field (the app makes such a row provisional when it migrates, apps/mobile data/migrations.ts V10).
    const begun = { kind: "profile", key: "profile", value: '{"firstName":"Alex","onboarded":false}', t: 5_000, device: "dPhone", deleted: false };
    const finished = write(null, { firstName: "Kim", onboarded: true }, 3, "dPad");
    expect(merged(begun, finished)).toMatchObject({ firstName: "Alex", onboarded: true });
    expect(merged(finished, begun)).toMatchObject({ firstName: "Alex", onboarded: true });
    // Two whole rows: the later one, not done, keeps its other fields; done stays.
    const done = { ...begun, value: '{"firstName":"Kim","onboarded":true}', t: 4_000, device: "dPad" };
    expect(merged(begun, done)).toMatchObject({ firstName: "Alex", onboarded: true });
    // A clearing and a tombstone don't undo it either.
    expect(merged(finished, write(null, { onboarded: undefined }, 9_000, "dPhone")).onboarded).toBe(true);
    expect(merged(finished, { ...begun, value: "{}", deleted: true }).onboarded).toBe(true);
  });

  it("takes a tombstone as every field cleared at its stamp", () => {
    const set = write(null, { firstName: "Alex" }, 100, "dA");
    const gone: SyncRow = { kind: "profile", key: "profile", value: "{}", t: 200, device: "dB", deleted: true };
    expect(merged(set, gone)).toEqual({ "~": { "*": [200, "dB"] } });
  });
});
