import { describe, expect, it } from "vitest";
import type { SyncRow } from "./rows";
import { MAX_EVENT_TIME } from "../learning/events";
import { decodeStateFile, encodeStateFile } from "./stateFile";

const ROWS: SyncRow[] = [
  { kind: "profile", key: "profile", value: '{"onboarded":true,"track":"bwl"}', t: 1_700_000_000_000, device: "dPhone", deleted: false },
  { kind: "todo", key: "t1", value: '{"text":"Übungsblatt \\"3\\"","done":false}', t: 1_700_000_000_001, device: "dPad", deleted: true },
  // A kind and fields only a newer app knows.
  { kind: "examPlan", key: "B110:WS 2026/27", value: '{"slots":[1,2,3],"nested":{"x":null}}', t: 1_700_000_000_002, device: "dMac", deleted: false },
  // An assistant's change, counting from when it was sent, and a writer only a newer app knows.
  { kind: "tick", key: "S100:3", value: '{"done":true}', t: 1_700_000_000_003, device: "dPad", deleted: false, origin: "assistant", effectiveAt: 1_699_999_000_000 },
  { kind: "tick", key: "S100:4", value: '{"done":true}', t: 1_700_000_000_004, device: "dPad", deleted: false, origin: "tutor" },
  // The student's edit that counts from after its stamp (over a device whose clock runs ahead), and the Lernplan settings, whose
  // time is the share's: the student's, counting from another time than the stamp.
  { kind: "todo", key: "t3", value: '{"done":true}', t: 1_700_000_000_005, device: "dPhone", deleted: false, effectiveAt: 1_700_086_400_001 },
  { kind: "setting", key: "studyPlan", value: '{"sharePercent":70}', t: 1_700_000_000_006, device: "dPhone", deleted: false, effectiveAt: 0 },
];

describe("state file", () => {
  it("reads back exactly what it wrote, unknown kinds and fields included", () => {
    const { text, skipped } = encodeStateFile("dPhone", ROWS);
    expect(skipped).toBe(0);
    expect(decodeStateFile(text)).toEqual({ kind: "ok", device: "dPhone", rows: ROWS, skipped: 0 });
  });

  it("writes who wrote a value and when it counts from only where they aren't the student's at the stamp", () => {
    const student = { kind: "todo", key: "t2", value: "{}", t: 5, device: "dPhone", deleted: false, origin: "student", effectiveAt: 5 };
    const { text } = encodeStateFile("dPhone", [student]);
    expect(text).toContain('["todo","t2",5,"dPhone",0,{}]');
    expect(decodeStateFile(text)).toMatchObject({ rows: [{ kind: "todo", key: "t2", value: "{}", t: 5, device: "dPhone", deleted: false }] });
    const decoded = decodeStateFile(text);
    expect(decoded.kind === "ok" ? Object.keys(decoded.rows[0] ?? {}) : null).not.toContain("origin");
  });

  it("leaves out a row whose value isn't JSON, and the rest stays readable", () => {
    const { text, skipped } = encodeStateFile("dPhone", [...ROWS, { ...ROWS[0]!, key: "broken", value: "{not json" }]);
    expect(skipped).toBe(1);
    const decoded = decodeStateFile(text);
    expect(decoded.kind === "ok" ? decoded.rows : null).toEqual(ROWS);
  });

  it("skips and counts rows that aren't rows, keeps the others", () => {
    const text = JSON.stringify({
      v: 1,
      device: "dPad",
      rows: [
        ["todo", "a", 5, "dPad", 0, { text: "ok" }],
        ["todo", "b", -1, "dPad", 0, {}],
        ["todo", "c", 5, "d Pad with spaces", 0, {}],
        ["", "d", 5, "dPad", 0, {}],
        ["todo", "e", 5.5, "dPad", 0, {}],
        ["todo", "f", 5, "dPad", 2, {}],
        ["todo", "g", 5, "dPad", 0],
        ["tick", "h", 5, "dPad", 0, {}, "", 4],
        ["tick", "i", 5, "dPad", 0, {}, "assistant", -4],
        ["tick", "j", 5, "dPad", 0, {}, "assistant", 4],
        "not a row",
      ],
    });
    expect(decodeStateFile(text)).toEqual({
      kind: "ok",
      device: "dPad",
      rows: [
        { kind: "todo", key: "a", value: '{"text":"ok"}', t: 5, device: "dPad", deleted: false },
        { kind: "tick", key: "j", value: "{}", t: 5, device: "dPad", deleted: false, origin: "assistant", effectiveAt: 4 },
      ],
      skipped: 9,
    });
  });

  it("says when a file isn't one, and when a newer app changed the format", () => {
    expect(decodeStateFile("")).toEqual({ kind: "unreadable" });
    expect(decodeStateFile('{"v":1,"device":"dA","rows":[')).toEqual({ kind: "unreadable" });
    expect(decodeStateFile('{"v":1,"rows":[]}')).toEqual({ kind: "unreadable" });
    expect(decodeStateFile("[]")).toEqual({ kind: "unreadable" });
    expect(decodeStateFile('{"v":2,"device":"dA","rows":[],"more":1}')).toEqual({ kind: "newer", version: 2 });
  });

  it("ignores top-level fields a later version adds without raising v", () => {
    expect(decodeStateFile('{"v":1,"device":"dA","rows":[],"written":123}')).toEqual({ kind: "ok", device: "dA", rows: [], skipped: 0 });
  });

  it("skips a row whose time or start lies past MAX_EVENT_TIME, which would win every merge", () => {
    const text = JSON.stringify({
      v: 1,
      device: "dPad",
      rows: [
        ["todo", "a", MAX_EVENT_TIME, "dPad", 0, {}],
        ["todo", "b", MAX_EVENT_TIME + 1, "dPad", 0, {}],
        ["tick", "c", 5, "dPad", 0, {}, "assistant", MAX_EVENT_TIME + 1],
      ],
    });
    expect(decodeStateFile(text)).toMatchObject({ kind: "ok", rows: [{ key: "a", t: MAX_EVENT_TIME }], skipped: 2 });
  });
});
