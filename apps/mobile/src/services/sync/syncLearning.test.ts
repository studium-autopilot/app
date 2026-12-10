import { describe, expect, it } from "vitest";
import { withOptions } from "@studium-autopilot/core";
import { insertEvent, putOptionVersions } from "../../data/learningRepo";
import { migrate } from "../../data/migrations";
import { openNodeDb } from "../../data/testing/nodeDb";
import { syncedTx } from "../../data/testing/syncedTx";
import { mergeEvents } from "./syncLearning";

const T = Date.UTC(2026, 10, 16, 13, 0);

describe("events merged again (an own month file read back after its write, every device's files at each change)", () => {
  it("count only those the log didn't hold, so a sync that brought nothing new replays no card and reloads nothing", async () => {
    const db = openNodeDb();
    await migrate(db);
    const tx = syncedTx(db);
    const held = { id: "dPad:0.abcdefgh", device: "dPad", seq: 0, t: T, kind: "bury" as const, cardId: "k1" };
    const next = { id: "dPad:1.abcdefgh", device: "dPad", seq: 1, t: T + 1, kind: "bury" as const, cardId: "k2" };
    const first = await mergeEvents(tx, [{ source: "dPad", events: [held] }], []);
    const again = await mergeEvents(tx, [{ source: "dPad", events: [held, next] }], []);
    const nothing = await mergeEvents(tx, [{ source: "dPad", events: [held, next] }, { source: null, events: [held] }], []);
    await db.close();
    expect([first, again, nothing].map((one) => [one.added, one.latest])).toEqual([[1, T], [1, T + 1], [0, 0]]);
  });
});

describe("options another device changed, merged with no new events", () => {
  it("replay every card when they count from the time of the latest event applied here, which they schedule too", async () => {
    const outcomes: boolean[] = [];
    for (const from of [T, T + 1]) {
      const db = openNodeDb();
      await migrate(db);
      const tx = syncedTx(db);
      await insertEvent(tx, { id: "dMe:0", device: "dMe", seq: 0, t: T, kind: "bury", cardId: "k1" });
      // Another device's first options, made at `from` before it had this device's event.
      await putOptionVersions(tx, withOptions([], { learningSteps: [5] }, from, 0), { at: from + 1, by: "dPad" });
      outcomes.push((await mergeEvents(tx, [], [])).replayedAll);
      await db.close();
    }
    expect(outcomes).toEqual([true, false]);
  });
});
