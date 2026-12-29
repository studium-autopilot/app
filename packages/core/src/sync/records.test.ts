import { describe, expect, it } from "vitest";
import { seededUnit } from "../hash";
import { deleteRecord, editRecord } from "./records";
import { compareRows, mergeRows, rowId, rowsToApply, type SyncRow } from "./rows";

const FIELDS = ["status", "grade", "plannedSemester", "zNewer"];
const DEVICES = ["dA", "dB", "dC"];
const whole = (
  value: Record<string, unknown>,
  t: number,
  device: string,
  deleted = false,
  kind = "module",
): SyncRow => ({
  kind,
  key: "B110",
  value: JSON.stringify(value),
  t,
  device,
  deleted,
});
const valueOf = (row: SyncRow) => JSON.parse(row.value) as Record<string, unknown>;
const merge = (...rows: SyncRow[]) => mergeRows(rows).get(rowId(rows[0]!))!;

/** Versions as devices make them: edits and deletions over one another, and rows an older app wrote or deleted whole. */
function history(seed: string, count: number, kind: string): SyncRow[] {
  const pick = (part: string, n: number) => Math.floor(seededUnit(`${seed}:${part}`) * n);
  const made: SyncRow[] = [];
  for (let i = 0; i < count; i++) {
    const stamp = { t: 1000 + pick(`t${i}`, 8), device: DEVICES[pick(`d${i}`, 3)]! };
    // Now and then an assistant's change, which counts from when it was sent.
    const sent = { origin: "assistant", from: stamp.t - pick(`s${i}`, 6), weighed: true };
    // And now and then a write that says nothing of whether the thing is there.
    const parts = kind === "board" && pick(`p${i}`, 2) === 0 ? { parts: true } : {};
    const at = { ...(pick(`o${i}`, 4) === 0 ? { ...stamp, ...sent } : stamp), ...parts };
    const fields = Object.fromEntries(
      FIELDS.filter((f) => pick(`${f}${i}`, 3) > 0).map((f) => [f, pick(`${f}v${i}`, 3)]),
    );
    const held = made.length > 0 && pick(`h${i}`, 4) > 0 ? made[pick(`w${i}`, made.length)]! : null;
    const act = pick(`a${i}`, 6);
    if (act === 0) made.push(whole(fields, at.t, at.device, false, kind));
    else if (act === 1) made.push(whole(fields, at.t, at.device, true, kind));
    else if (act === 2 && held && !held.deleted) made.push(deleteRecord(held, at) ?? held);
    else made.push(editRecord(held, kind, "B110", fields, at) ?? whole(fields, at.t, at.device, false, kind));
  }
  return made;
}

describe("records merged field by field", () => {
  it.each(["module", "board"])("come to one %s whatever the order, the grouping and the repeats", (kind) => {
    for (let i = 0; i < 400; i++) {
      const rows = history(`h${i}`, 5, kind);
      const expected = merge(...rows);
      const order = [...rows].sort((a, b) => seededUnit(`${i}${a.t}${a.value}`) - seededUnit(`${i}${b.t}${b.value}`));
      expect(merge(...order)).toEqual(expected);
      expect(merge(merge(...rows.slice(0, 2)), merge(...rows.slice(2)))).toEqual(expected);
      expect(merge(merge(...rows.slice(3)), merge(...rows.slice(0, 3)), ...rows)).toEqual(expected);
      expect(rowsToApply(new Map([[rowId(expected), expected]]), rows)).toEqual([]);
    }
  });

  it("let an assistant's change give way to what the student wrote after it was sent, here and where the devices meet", () => {
    const card = (front: string, back: string) => ({ kind: "basic", front, back, chapter: null });
    const made = editRecord(null, "note", "n1", card("Alt?", "alt"), { t: 50, device: "dA" })!;
    const mine = editRecord(made, "note", "n1", card("Alt?", "meins"), { t: 150, device: "dB" })!;
    // Sent at 100, applied at 200, when this device had not heard of the student's edit yet.
    const assistant = { t: 200, device: "dA", from: 100, origin: "assistant", weighed: true };
    const rewritten = editRecord(made, "note", "n1", card("Neu?", "neu"), assistant)!;
    expect(rewritten).toMatchObject({ t: 200, effectiveAt: 100, origin: "assistant" });
    // The student's card, whole: never the assistant's question over their answer.
    for (const met of [merge(rewritten, mine), merge(mine, rewritten)]) {
      expect(valueOf(met)).toMatchObject(card("Alt?", "meins"));
      expect(met.origin).toBeUndefined();
    }
    const deleted = deleteRecord(made, assistant)!;
    expect(deleted).toMatchObject({ deleted: true, effectiveAt: 100, origin: "assistant" });
    for (const met of [merge(deleted, mine), merge(mine, deleted)]) expect(met.deleted).toBe(false);
    expect(editRecord(mine, "note", "n1", card("Neu?", "neu"), assistant)).toBeNull();
    expect(deleteRecord(mine, assistant)).toBeNull();
    // What the student wrote before it was sent gives way, and their own next edit wins again.
    const early = editRecord(made, "note", "n1", card("Alt?", "früh"), { t: 90, device: "dB" })!;
    expect(valueOf(merge(early, rewritten))).toMatchObject(card("Neu?", "neu"));
    const again = editRecord(rewritten, "note", "n1", card("Neu?", "besser"), { t: 210, device: "dB" })!;
    expect(valueOf(merge(rewritten, again, mine))).toMatchObject(card("Neu?", "besser"));
  });

  it("take an assistant's change of one field beside the student's later edit of another, in whichever order they come", () => {
    const deck = (title: string, paused: boolean) => ({ title, paused });
    const made = editRecord(null, "deck", "d1", deck("Mathe", false), { t: 50, device: "dA" })!;
    const paused = editRecord(made, "deck", "d1", deck("Mathe", true), { t: 150, device: "dA" })!;
    // Sent at 120, after the title and before the pause.
    const assistant = { t: 200, device: "dA", from: 120, origin: "assistant", weighed: true };
    const here = editRecord(paused, "deck", "d1", deck("Analysis", true), assistant)!;
    const apart = merge(
      paused,
      editRecord(made, "deck", "d1", deck("Analysis", false), { ...assistant, device: "dB" })!,
    );
    for (const row of [here, apart, merge(here, paused)]) expect(valueOf(row)).toMatchObject(deck("Analysis", true));
    // A deletion after it was sent stands, whatever it changes.
    const deleted = deleteRecord(made, { t: 150, device: "dA" })!;
    expect(editRecord(deleted, "deck", "d1", deck("Analysis", false), assistant)).toBeNull();
  });

  it("don't let an assistant's change bring back what the student deleted after their own last edit", () => {
    const deck = (title: string, paused: boolean) => ({ title, paused });
    const made = editRecord(null, "deck", "d1", deck("Mathe", false), { t: 50, device: "dA" })!;
    const paused = editRecord(made, "deck", "d1", deck("Mathe", true), { t: 150, device: "dA" })!;
    const deleted = deleteRecord(made, { t: 151, device: "dB" })!;
    const assistant = { t: 300, device: "dA", from: 100, origin: "assistant", weighed: true };
    const renamed = editRecord(paused, "deck", "d1", deck("Analysis", true), assistant)!;
    // The row stays the student's later write, with the assistant's title in it, and apps up to 1.0.8 take it over too.
    expect(renamed).toMatchObject({ t: 150, device: "dA" });
    expect([renamed.origin, renamed.effectiveAt]).toEqual([undefined, undefined]);
    expect(valueOf(renamed)).toMatchObject(deck("Analysis", true));
    expect(compareRows(renamed, paused)).toBeGreaterThan(0);
    for (const met of [merge(renamed, deleted), merge(deleted, renamed)]) expect(met.deleted).toBe(true);
  });

  it("win in released apps over their own whole row of the same write, a deletion too", () => {
    const base = whole({ status: "open" }, 100, "dA");
    const edited = editRecord(base, "module", "B110", { status: "passed" }, { t: 150, device: "dA" })!;
    const gone = whole({ status: "open" }, 200, "dB", true);
    const merged = merge(edited, gone);
    expect([merged.deleted, valueOf(merged).status]).toEqual([true, "passed"]);
    expect(compareRows(merged, gone)).toBeGreaterThan(0);
  });

  it("name one writer whatever the grouping, also of versions with one stamp (a damaged file's)", () => {
    const made = (grade: number, origin?: string): SyncRow => ({
      ...whole({ status: "passed", grade }, 100, "dA"),
      ...(origin ? { origin } : {}),
    });
    const [a, b, c] = [made(1, "assistant"), made(2), made(3)];
    expect(merge(merge(a, b), c)).toEqual(merge(a, merge(b, c)));
    expect(merge(merge(c, b), a)).toEqual(merge(a, merge(b, c)));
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
    const gone = deleteRecord(base, { t: 200, device: "dA" })!;
    expect(merge(gone, edit(150)).deleted).toBe(true);
    const back = merge(edit(250), gone);
    expect([back.deleted, valueOf(back).status, valueOf(back).zNewer]).toEqual([false, "passed", 1]);
    expect(merge(whole({}, 200, "dOld", true), edit(150)).deleted).toBe(true);
  });

  it("win over a device whose clock runs ahead, and write nothing where nothing changed", () => {
    const ahead = whole({ status: "open" }, 9000, "dB");
    const edit = editRecord(ahead, "module", "B110", { status: "passed" }, { t: 500, device: "dA" })!;
    expect([valueOf(merge(ahead, edit)).status, edit.t]).toEqual(["passed", 500]);
    expect(merge(deleteRecord(ahead, { t: 500, device: "dA" })!, ahead).deleted).toBe(true);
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
    for (const row of [edit, deleteRecord(edit, { t: 300, device: "dA" })!]) expect(row.value).not.toContain('"~"');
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
    // Two devices set one field at the same moment: the device decides, and the row that knows both still ranks higher.
    const planned = (semester: string, device: string) =>
      editRecord(base, "module", "B110", { status: "open", plannedSemester: semester }, at(200, device))!;
    const [phone, pc, tablet] = [planned("WS 2026", "dA"), planned("SS 2026", "dB"), edit("attempt", 300, "dC")];
    const all = merge(phone, pc, tablet);
    expect(valueOf(all).plannedSemester).toBe("SS 2026");
    for (const partial of [merge(phone, tablet), merge(pc, tablet), merge(phone, pc)])
      expect([released(partial, all), released(all, partial)]).toEqual([all, all]);
  });

  it("keep a card's question and answer together, also where one device made it another kind of card", () => {
    const made = editRecord(
      null,
      "note",
      "n1",
      { kind: "basic", front: "Frage", back: "Antwort" },
      { t: 100, device: "dA" },
    )!;
    const gap = { kind: "cloze", front: "{{c1::Wort}}", back: "" };
    const cloze = editRecord(made, "note", "n1", gap, { t: 200, device: "dA" })!;
    const asked = { kind: "basic", front: "Bessere Frage", back: "Antwort" };
    const basic = editRecord(made, "note", "n1", asked, { t: 300, device: "dB" })!;
    expect(valueOf(merge(cloze, basic))).toMatchObject(asked);
    expect(valueOf(merge(basic, cloze))).toMatchObject(asked);
  });
});
