/**
 * This device's own month and a carrier's copy of it in its own folder (`writeOwnFiles`, docs/sync.md › Files, › Carrying): where
 * writes count (the relay) a copy read whole holding every own event of the month stands in for the own file the listing lacks,
 * and once it reads back without one of them the device writes its own file; on iCloud a device in use always keeps its own
 * file. A copy's read that doesn't come holds none of this device's own writes back: it never writes a copy.
 */
import { afterEach, describe, expect, it } from "vitest";
import { encodeEventFile } from "@studium-autopilot/core";
import type { DeviceConditions } from "./memoryCloud";
import { runSync } from "./runSync";
import { clock, closeWorlds, COPY, counted, HOUR, ids, NAME, rate, world, type World } from "./testing/carryWorld";

afterEach(closeWorlds);

const viaICloud = (w: World) => runSync(w.rt, w.icloud.backend());
async function viaRelay(w: World, conditions: Partial<DeviceConditions> = {}): Promise<void> {
  w.relayConditions = conditions;
  await runSync(w.rt, counted(w), null, "relay");
  w.relayConditions = {};
}

/** A world whose carrier holds two ratings of its own this month, read from its own iCloud file. */
async function rated(): Promise<{ w: World; me: string; own: string[] }> {
  const w = await world([]);
  const me = w.rt.device.deviceId;
  const events = [rate(me, 1), rate(me, 5)];
  w.icloud.put(me, NAME, encodeEventFile(events));
  await viaICloud(w);
  await viaICloud(w);
  return { w, me, own: events.map((event) => event.id) };
}

const puts = (w: World, me: string) => w.sent.filter((one) => one.startsWith(`PUT ${me}/`));

describe("a carrier's copy in this device's own folder", () => {
  it("R-B, iCloud: never stands in; with its data deleted the device writes its own file, which keeps every rating when the copy shrinks", async () => {
    const { w, me, own } = await rated();
    for (const path of [...w.icloud.files.keys()]) w.icloud.remove(path.split("/")[0]!, path.split("/")[1]!);
    // A carrier's copy holding all of the month is there before this device's next sync.
    w.icloud.put(me, COPY, encodeEventFile([rate(me, 1), rate(me, 5)]));
    await viaICloud(w);
    expect(ids(w.icloud, me)).toEqual(own);
    // A lagging carrier replaces the copy with what it holds (R1).
    clock.at += HOUR;
    w.icloud.put(me, COPY, encodeEventFile([rate(me, 1)]));
    for (let sync = 0; sync < 3; sync++, clock.at += HOUR) await viaICloud(w);
    expect(ids(w.icloud, me)).toEqual(own);
  });

  it("R-C, the relay: stands in, saving the PUT; read back without an own rating (two carriers raced), the own file is written", async () => {
    const { w, me, own } = await rated();
    w.relay.put(me, COPY, encodeEventFile([rate(me, 1), rate(me, 5)]));
    await viaRelay(w);
    expect([ids(w.relay, me), puts(w, me)]).toEqual([null, [`PUT ${me}/state.json`]]);
    w.relay.put(me, COPY, encodeEventFile([rate(me, 1)]));
    for (let sync = 0; sync < 3; sync++, clock.at += HOUR) await viaRelay(w);
    expect(ids(w.relay, me)).toEqual(own);
  });

  it("on the relay, one later rating of the month writes the month's own file", async () => {
    const { w, me, own } = await rated();
    w.relay.put(me, COPY, encodeEventFile([rate(me, 1), rate(me, 5)]));
    await viaRelay(w);
    w.icloud.put(me, NAME, encodeEventFile([rate(me, 1), rate(me, 5), rate(me, 6)]));
    await viaICloud(w);
    await viaRelay(w);
    expect(ids(w.relay, me)).toEqual([...own, rate(me, 6).id]);
  });

  it("whose read doesn't come holds none of this device's own files back: the month's own file goes up instead", async () => {
    const { w, me, own } = await rated();
    w.relay.put(me, COPY, encodeEventFile([rate(me, 1), rate(me, 5)]));
    await viaRelay(w, { pending: (file) => file.name === COPY });
    expect([puts(w, me), ids(w.relay, me)]).toEqual([[`PUT ${me}/state.json`, `PUT ${me}/${NAME}`], own]);
  });
});
