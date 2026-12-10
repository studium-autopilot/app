/**
 * What a device writes after it took a new id carries that id (docs/sync.md › A database in another container: under the new id
 * it writes its own folder anew): a rating's event (`learning_event.device`) and a row's stamp (`user_row.updated_by`), after
 * the rename at launch and after leaving the demo. Written under the old id, they would belong to the folder it gave up.
 */
import { copyFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { Clock } from "@studium-autopilot/core";
import { addDeck, addNote } from "../cardActions";
import { rateCard } from "../learningLog";
import { wipeAll } from "../reset";
import type { Runtime } from "../runtime";
import { createTestEnvironment } from "../testing/nodeDeps";
import { closeRuntime } from "./testing/hookedRuntime";
import { copyDatabase, launch } from "./testing/launch";

const clock: Clock = { now: () => Date.UTC(2026, 11, 5, 9) };

const open: Runtime[] = [];
afterEach(async () => {
  for (const rt of open.splice(0)) await closeRuntime(rt);
});

/** A deck, a note and a rating written now: the device of the newest own event and of the newest row. */
async function writesUnder(rt: Runtime): Promise<{ event: string | undefined; row: string | undefined }> {
  const deck = await addDeck(rt, { title: `Deck ${rt.learning.decks.length + 1}`, moduleCode: null });
  await addNote(rt, deck, { kind: "basic", front: "Q", back: "A" });
  await rateCard(rt, rt.learning.notes.at(-1)?.id ?? "", 3, 4000);
  const event = await rt.db.get<{ device: string }>("SELECT device FROM learning_event WHERE source IS NULL ORDER BY t DESC, seq DESC LIMIT 1");
  const row = await rt.db.get<{ by: string }>("SELECT updated_by AS by FROM user_row ORDER BY updated_at DESC LIMIT 1");
  return { event: event?.device, row: row?.by };
}

describe("a device that took a new id writes under it", () => {
  it("after the rename at launch (a backup restored onto a new phone)", async () => {
    const env = createTestEnvironment();
    const old = (await launch(11, clock, env)).rt;
    await writesUnder(old);
    const oldId = old.device.deviceId;
    await closeRuntime(old);
    const backup = join(env.root, "backup.db");
    copyFileSync(env.dbPath, backup);
    const rt = (await launch(37, clock, copyDatabase(backup))).rt;
    open.push(rt);
    expect(rt.device.deviceId).not.toBe(oldId);
    expect(await writesUnder(rt)).toEqual({ event: rt.device.deviceId, row: rt.device.deviceId });
  });

  it("after leaving the demo", async () => {
    const rt = (await launch(11, clock)).rt;
    open.push(rt);
    await writesUnder(rt);
    const oldId = rt.device.deviceId;
    await wipeAll(rt);
    expect(rt.device.deviceId).not.toBe(oldId);
    expect(await writesUnder(rt)).toEqual({ event: rt.device.deviceId, row: rt.device.deviceId });
  });
});
