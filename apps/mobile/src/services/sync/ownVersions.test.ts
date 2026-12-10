import { afterEach, describe, expect, it } from "vitest";
import { encodeStateFile, STATE_FILE, type Clock, type SyncRow } from "@studium-autopilot/core";
import type { Runtime } from "../runtime";
import * as study from "../studyActions";
import { memoryCloud } from "./memoryCloud";
import { runSync, setSync } from "./runSync";
import { closeRuntime, raceDevice } from "./testing/hookedRuntime";
import { recording } from "./testing/recording";

const T0 = Date.UTC(2026, 10, 16, 13, 0);
const MIN = 60_000;
const clock: Clock = { now: () => T0 };

const runtimes: Runtime[] = [];
afterEach(async () => {
  for (const rt of runtimes.splice(0)) await closeRuntime(rt);
});

/** A device with the relay's switch on (it starts off). */
async function device(seed: number): Promise<Runtime> {
  const { rt } = await raceDevice(seed, clock);
  runtimes.push(rt);
  await setSync(rt, "relay", { on: true });
  return rt;
}

const padTodo = (text: string, t: number): SyncRow => ({
  kind: "todo", key: `pad-${t}`, value: JSON.stringify({ id: `pad-${t}`, text, done: false, position: 0 }), t, device: "dPad", deleted: false,
});
const todos = (rt: Runtime) => rt.user.todos.map((todo) => todo.text).sort();

describe("a backend that answers a write with the file's version and the listing's number (the relay)", () => {
  it("after an own write, the next sync downloads no own file and its listing is unchanged (a 304) while nothing else changed", async () => {
    const relay = memoryCloud("space-1", { sequenced: true, skipEchoWrites: true });
    const phone = await device(11);
    const me = phone.device.deviceId;
    const backend = recording(relay.backend());
    await study.addTodo(phone, { text: "Heute notiert" });
    await runSync(phone, backend, null, "relay");
    expect(backend.recorded.writes).toEqual([`${me}/${STATE_FILE}`]);

    backend.clear();
    await runSync(phone, backend, null, "relay");
    expect(backend.recorded).toEqual({ lists: ["unchanged"], reads: [], writes: [] });
    expect(phone.device.relay.lastSyncAt).toBe(T0);
  });

  it("still reads what another device wrote after this device's own write", async () => {
    const relay = memoryCloud("space-1", { sequenced: true, skipEchoWrites: true });
    const phone = await device(11);
    const backend = recording(relay.backend());
    await study.addTodo(phone, { text: "Heute notiert" });
    await runSync(phone, backend, null, "relay");
    relay.put("dPad", STATE_FILE, encodeStateFile("dPad", [padTodo("Auf dem iPad notiert", T0 - MIN)]).text);

    backend.clear();
    await runSync(phone, backend, null, "relay");
    expect([backend.recorded.lists, backend.recorded.reads]).toEqual([["listing"], [`dPad/${STATE_FILE}`]]);
    expect(todos(phone)).toEqual(["Auf dem iPad notiert", "Heute notiert"]);
  });

  it("after a write that raced another device's, the next listing is a full one, so that device's file isn't hidden behind a 304", async () => {
    const relay = memoryCloud("space-1", { sequenced: true, skipEchoWrites: true });
    const phone = await device(11);
    relay.put("dPad", STATE_FILE, encodeStateFile("dPad", [padTodo("Auf dem iPad notiert", T0 - 2 * MIN)]).text);
    await runSync(phone, relay.backend(), null, "relay");
    await study.addTodo(phone, { text: "Heute notiert" });
    // The iPad writes between the phone's listing and its write: the phone's write answers a number two above its listing's.
    const plain = relay.backend();
    const racing = recording({
      ...plain,
      write: (device, name, text) => {
        relay.put("dPad", STATE_FILE, encodeStateFile("dPad", [padTodo("Auf dem iPad notiert", T0 - 2 * MIN), padTodo("Gleichzeitig", T0 - MIN)]).text);
        return plain.write(device, name, text);
      },
    });
    await runSync(phone, racing, null, "relay");
    expect(phone.device.relay.listed).toBeNull();

    const backend = recording(relay.backend());
    await runSync(phone, backend, null, "relay");
    expect(backend.recorded.lists).toEqual(["listing"]);
    expect(todos(phone)).toEqual(["Auf dem iPad notiert", "Gleichzeitig", "Heute notiert"]);
  });

  it("a backend without either (iCloud) reads its own file back once, as before, and lists in full every time", async () => {
    const cloud = memoryCloud();
    const phone = await device(11);
    const me = phone.device.deviceId;
    const backend = recording(cloud.backend());
    await study.addTodo(phone, { text: "Heute notiert" });
    await runSync(phone, backend);
    backend.clear();
    await runSync(phone, backend);
    expect(backend.recorded).toEqual({ lists: ["listing"], reads: [`${me}/${STATE_FILE}`], writes: [] });
    backend.clear();
    await runSync(phone, backend);
    expect(backend.recorded).toEqual({ lists: ["listing"], reads: [], writes: [] });
  });
});
