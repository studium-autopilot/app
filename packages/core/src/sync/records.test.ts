import { describe, expect, it } from "vitest";
import { seededUnit } from "../hash";
import { deleteRecord, editRecord } from "./records";
import { compareRows, mergeRows, rowId, rowsToApply, type SyncRow } from "./rows";

const FIELDS = ["status", "grade", "plannedSemester", "zNewer"];
const DEVICES = ["dA", "dB", "dC"];
const whole = (value: Record<string, unknown>, t: number, device: string, deleted = false): SyncRow => ({
  kind: "module",
  key: "B110",
  value: JSON.stringify(value),
  t,
  device,
  deleted,
});
const valueOf = (row: SyncRow) => JSON.parse(row.value) as Record<string, unknown>;
const merge = (...rows: SyncRow[]) => mergeRows(rows).get(rowId(rows[0]!))!;

/** Versions as devices make them: edits and deletions over one another, and rows an older app wrote or deleted whole. */
function history(seed: string, count: number): SyncRow[] {
  const pick = (part: string, n: number) => Math.floor(seededUnit(`${seed}:${part}`) * n);
  const made: SyncRow[] = [];
  for (let i = 0; i < count; i++) {
    const at = { t: 1000 + pick(`t${i}`, 8), device: DEVICES[pick(`d${i}`, 3)]! };
    const fields = Object.fromEntries(
      FIELDS.filter((f) => pick(`${f}${i}`, 3) > 0).map((f) => [f, pick(`${f}v${i}`, 3)]),
    );
    const held = made.length > 0 && pick(`h${i}`, 4) > 0 ? made[pick(`w${i}`, made.length)]! : null;
    const act = pick(`a${i}`, 6);
    if (act === 0) made.push(whole(fields, at.t, at.device));
    else if (act === 1) made.push(whole(fields, at.t, at.device, true));
    else if (act === 2 && held && !held.deleted) made.push(deleteRecord(held, at));
    else made.push(editRecord(held, "module", "B110", fields, at) ?? whole(fields, at.t, at.device));
  }
  return made;
}

describe("records merged field by field", () => {
  it("come to one row whatever the order, the grouping and the repeats", () => {
    for (let i = 0; i < 400; i++) {
      const rows = history(`h${i}`, 5);
      const expected = merge(...rows);
      const order = [...rows].sort((a, b) => seededUnit(`${i}${a.t}${a.value}`) - seededUnit(`${i}${b.t}${b.value}`));
      expect(merge(...order)).toEqual(expected);
      expect(merge(merge(...rows.slice(0, 2)), merge(...rows.slice(2)))).toEqual(expected);
      expect(merge(merge(...rows.slice(3)), merge(...rows.slice(0, 3)), ...rows)).toEqual(expected);
      expect(rowsToApply(new Map([[rowId(expected), expected]]), rows)).toEqual([]);
    }
  });

  it("keep both devices' edits, and the later one of the same field", () => {
    const base = whole({ status: "open" }, 100, "dA");
    const phone = editRecord(
      base,
      "module",
      "B110",
      { status: "open", plannedSemester: "SS 2026" },
      { t: 200, device: "dA" },
    )!;
    const pc = editRecord(base, "module", "B110", { status: "passed", grade: 1.7 }, { t: 300, device: "dB" })!;
    expect(valueOf(merge(phone, pc))).toMatchObject({ status: "passed", grade: 1.7, plannedSemester: "SS 2026" });
    const later = editRecord(pc, "module", "B110", { status: "passed", grade: 1.3 }, { t: 400, device: "dA" })!;
    expect(valueOf(merge(later, pc, phone))).toMatchObject({ grade: 1.3, plannedSemester: "SS 2026" });
  });

  it("keep both when each device was the first to touch the thing, whichever came later", () => {
    const state = (value: Record<string, unknown>, t: number, device: string) =>
      editRecord(null, "eventState", "ev", value, { t, device })!;
    const note = { done: false, hidden: false, note: "Raum tauschen" };
    for (const [first, second] of [
      [100, 200],
      [200, 100],
    ] as const) {
      const both = merge(state({ done: true, hidden: false }, first, "dA"), state(note, second, "dB"));
      expect(valueOf(both)).toMatchObject({ done: true, hidden: false, note: "Raum tauschen" });
    }
  });

  it("never mix a group: a status keeps the grade it was written with", () => {
    const base = whole({ status: "passed", grade: 2 }, 100, "dA");
    const failed = editRecord(base, "module", "B110", { status: "failed" }, { t: 300, device: "dA" })!;
    const graded = editRecord(base, "module", "B110", { status: "passed", grade: 1 }, { t: 200, device: "dB" })!;
    expect(valueOf(merge(failed, graded)).status).toBe("failed");
    expect("grade" in valueOf(merge(graded, failed))).toBe(false);
  });

  it("keep a deletion a deletion, unless an edit came after it, which brings the thing back whole", () => {
    const base = whole({ status: "open", zNewer: 1 }, 100, "dA");
    const edit = (t: number) =>
      editRecord(base, "module", "B110", { status: "passed", zNewer: 1 }, { t, device: "dB" })!;
    const gone = deleteRecord(base, { t: 200, device: "dA" });
    expect(merge(gone, edit(150)).deleted).toBe(true);
    const back = merge(edit(250), gone);
    expect([back.deleted, valueOf(back).status, valueOf(back).zNewer]).toEqual([false, "passed", 1]);
    expect(merge(whole({}, 200, "dOld", true), edit(150)).deleted).toBe(true);
  });

  it("win over a device whose clock runs ahead, and write nothing where nothing changed", () => {
    const ahead = whole({ status: "open" }, 9000, "dB");
    const edit = editRecord(ahead, "module", "B110", { status: "passed" }, { t: 500, device: "dA" })!;
    expect([valueOf(merge(ahead, edit)).status, edit.t]).toEqual(["passed", 500]);
    expect(merge(deleteRecord(ahead, { t: 500, device: "dA" }), ahead).deleted).toBe(true);
    expect(editRecord(ahead, "module", "B110", { status: "open" }, { t: 10_000, device: "dA" })).toBeNull();
  });

  it("read in apps up to 1.0.8 as the whole row they know: no `~`, which they would merge by field", () => {
    const base = whole({ status: "open" }, 100, "dA");
    const edit = editRecord(
      base,
      "module",
      "B110",
      { status: "open", plannedSemester: "SS 2026" },
      { t: 200, device: "dB" },
    )!;
    for (const row of [edit, deleteRecord(edit, { t: 300, device: "dA" })]) expect(row.value).not.toContain('"~"');
    expect(compareRows(edit, base)).toBeGreaterThan(0);
  });

  it("are taken over whole by released apps, which keep the later version and of one version the larger text", () => {
    const released = (...rows: SyncRow[]) => rows.reduce((a, b) => (compareRows(a, b) >= 0 ? a : b));
    const values = {
      status: "passed",
      grade: 1.7,
      plannedSemester: "SS 2026",
      countsIn: "x",
      attempt: 2,
      additional: true,
    };
    const fields = Object.keys(values) as (keyof typeof values)[];
    const at = (t: number, device: string) => ({ t, device });
    const base = whole({ status: "open" }, 100, "dA");
    const edit = (field: keyof typeof values, t: number, device: string) =>
      editRecord(base, "module", "B110", { status: "open", [field]: values[field] }, at(t, device))!;
    for (const one of fields)
      for (const other of fields.filter((field) => field !== one)) {
        const [phone, pc] = [edit(one, 200, "dA"), edit(other, 300, "dB")];
        const merged = merge(phone, pc);
        for (const rows of [
          [phone, pc, merged],
          [merged, pc, phone],
          [pc, merged],
        ] as const)
          expect(released(...rows)).toEqual(merged);
        // A third device's edit merged in on one device only, before all have met.
        const tablet = edit(
          fields.find((field) => field !== one && field !== other)!,
          250,
          "dC",
        );
        expect(released(merge(pc, tablet), merge(phone, pc, tablet), merged)).toEqual(merge(phone, pc, tablet));
      }
  });
});
