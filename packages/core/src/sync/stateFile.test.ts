import { describe, expect, it } from "vitest";
import { MAX_EVENT_TIME } from "../learning/events";
import type { SyncRow } from "./rows";
import { decodeStateFile, encodeStateFile } from "./stateFile";

const ROWS: SyncRow[] = [
  {
    kind: "profile",
    key: "profile",
    value: '{"onboarded":true}',
    t: 1_700_000_000_000,
    device: "dPhone",
    deleted: false,
  },
  { kind: "todo", key: "t1", value: '{"done":false}', t: 1_700_000_000_001, device: "dPad", deleted: true },
  { kind: "examPlan", key: "B110", value: '{"slots":[1,2]}', t: 1_700_000_000_002, device: "dMac", deleted: false },
  {
    kind: "tick",
    key: "S100:3",
    value: '{"done":true}',
    t: 1_700_000_000_003,
    device: "dPad",
    deleted: false,
    origin: "assistant",
    effectiveAt: 1_699_999_000_000,
  },
];

describe("state file", () => {
  it("round-trips rows including unknown kinds, omits default student origin, and skips broken JSON values", () => {
    const { text, skipped } = encodeStateFile("dPhone", [...ROWS, { ...ROWS[0]!, key: "broken", value: "{bad" }]);
    expect(skipped).toBe(1);
    expect(decodeStateFile(text)).toEqual({ kind: "ok", device: "dPhone", rows: ROWS, relayRows: [], skipped: 0 });
    const minimal = encodeStateFile("dPhone", [
      {
        kind: "todo",
        key: "t2",
        value: "{}",
        t: 5,
        device: "dPhone",
        deleted: false,
        origin: "student",
        effectiveAt: 5,
      },
    ]);
    expect(minimal.text).toContain('["todo","t2",5,"dPhone",0,{}]');
  });

  it("keeps the relay's own rows in a part of their own, which the file has only with some", () => {
    const board: SyncRow = { ...ROWS[0]!, kind: "board", key: "gym", value: '{"state":"on"}' };
    const { text } = encodeStateFile("dPhone", ROWS, [board]);
    expect(decodeStateFile(text)).toEqual({
      kind: "ok",
      device: "dPhone",
      rows: ROWS,
      relayRows: [board],
      skipped: 0,
    });
    // What an app before it reads: `rows`, without a trace of the others.
    expect(JSON.stringify((JSON.parse(text) as { rows: unknown }).rows)).not.toContain('["board",');
    expect(encodeStateFile("dPhone", ROWS).text).not.toContain("relay");
  });

  it("skips malformed or past-MAX_EVENT_TIME rows and detects unreadable or newer versions", () => {
    const text = JSON.stringify({
      v: 1,
      device: "dPad",
      rows: [
        ["todo", "a", MAX_EVENT_TIME, "dPad", 0, {}],
        ["todo", "b", MAX_EVENT_TIME + 1, "dPad", 0, {}],
        ["todo", "c", -1, "dPad", 0, {}],
        "bad",
      ],
    });
    expect(decodeStateFile(text)).toMatchObject({ kind: "ok", rows: [{ key: "a", t: MAX_EVENT_TIME }], skipped: 3 });
    expect(decodeStateFile("")).toEqual({ kind: "unreadable" });
    expect(decodeStateFile('{"v":2,"device":"dA","rows":[]}')).toEqual({ kind: "newer", version: 2 });
  });
});
