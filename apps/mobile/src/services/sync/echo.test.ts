/**
 * The echo write: a sync that only merged other devices' rows, which their files carry already. iCloud writes this device's state
 * file after it as after every merge; the relay, whose writes count against the plan, leaves it unwritten (the covered state,
 * `SyncBackend.skipEchoWrites`, docs/sync.md › Files).
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { STATE_FILE, SYNC_FORMAT, type Clock } from "@studium-autopilot/core";
import type { Runtime } from "../runtime";
import * as study from "../studyActions";
import { memoryCloud, type MemoryCloud } from "./memoryCloud";
import { runSync, setSync } from "./runSync";
import { closeRuntime, raceDevice } from "./testing/hookedRuntime";
import { recording } from "./testing/recording";

const T0 = Date.UTC(2026, 10, 16, 13, 0);
let now = T0;
const clock: Clock = { now: () => now };

const runtimes: Runtime[] = [];
beforeEach(() => {
  now = T0;
});
afterEach(async () => {
  for (const rt of runtimes.splice(0)) await closeRuntime(rt);
});

async function device(seed: number): Promise<Runtime> {
  const { rt } = await raceDevice(seed, clock);
  runtimes.push(rt);
  return rt;
}

/** A backend that skips echo writes, as the relay's does. */
const skippingCloud = () => memoryCloud("account-1", { skipEchoWrites: true });
const todos = (rt: Runtime) => rt.user.todos.map((todo) => todo.text).sort();
const stateOf = (cloud: MemoryCloud, rt: Runtime) => cloud.files.get(`${rt.device.deviceId}/${STATE_FILE}`);

/** The phone and the iPad each wrote a to-do, the iPad after reading the phone's; the phone hasn't read the iPad's yet. */
async function twoDevices(cloud: MemoryCloud) {
  const phone = await device(11);
  const pad = await device(23);
  await study.addTodo(phone, { text: "Auf dem iPhone notiert" });
  await runSync(phone, cloud.backend());
  await study.addTodo(pad, { text: "Auf dem iPad notiert" });
  await runSync(pad, cloud.backend());
  return { phone, pad };
}

describe("through iCloud, a merge of another device's rows only", () => {
  it("writes the state file, as after every merge, and nothing more at the next sync", async () => {
    const cloud = memoryCloud();
    const { phone } = await twoDevices(cloud);
    const backend = recording(cloud.backend());
    await runSync(phone, backend);
    expect(todos(phone)).toEqual(["Auf dem iPad notiert", "Auf dem iPhone notiert"]);
    expect(backend.recorded.writes).toEqual([`${phone.device.deviceId}/${STATE_FILE}`]);
    expect(stateOf(cloud, phone)?.text ?? "").toContain("Auf dem iPad notiert");
    backend.clear();
    await runSync(phone, backend);
    expect(backend.recorded.writes).toEqual([]);
  });

  it("leaves no row on another device's file only: a new device finds it after that file went back and this device never synced again", async () => {
    const cloud = memoryCloud();
    const phone = await device(11);
    const pad = await device(23);
    await study.addTodo(pad, { text: "Abgeben" });
    await study.addTodo(phone, { text: "Telefon" });
    for (const rt of [pad, phone, pad, phone]) await runSync(rt, cloud.backend());
    const padBefore = stateOf(cloud, pad)?.text ?? "";
    now += 60_000;
    await study.setTodoDone(pad, pad.user.todos.find((todo) => todo.text === "Abgeben")?.id ?? "", true);
    await runSync(pad, cloud.backend());
    await runSync(phone, cloud.backend());
    // The iPad's Quick Start clone, from before the tick, wins; the old iPad is erased, and the phone isn't used again.
    cloud.put(pad.device.deviceId, STATE_FILE, padBefore);
    const fresh = await device(41);
    await runSync(fresh, cloud.backend());
    expect(fresh.user.todos.find((todo) => todo.text === "Abgeben")?.done).toBe(true);
  });
});

describe("through a backend that skips echo writes, a merge of another device's rows only", () => {
  it("writes no state file: the other device's file carries those rows already", async () => {
    const cloud = skippingCloud();
    const { phone } = await twoDevices(cloud);
    const before = stateOf(cloud, phone);
    const backend = recording(cloud.backend());
    await runSync(phone, backend);
    expect(todos(phone)).toEqual(["Auf dem iPad notiert", "Auf dem iPhone notiert"]);
    expect(backend.recorded.writes).toEqual([]);
    expect(stateOf(cloud, phone)).toBe(before);
    expect(phone.device.sync.lastSyncAt).toBe(T0);
    // Nor at the next sync, which reads nothing new.
    await runSync(phone, backend);
    expect(backend.recorded.writes).toEqual([]);
  });

  it("leaves every row to a new device, which reads every device's file", async () => {
    const cloud = skippingCloud();
    const { phone } = await twoDevices(cloud);
    await runSync(phone, cloud.backend());
    const mac = await device(37);
    await runSync(mac, cloud.backend());
    expect(todos(mac)).toEqual(["Auf dem iPad notiert", "Auf dem iPhone notiert"]);
  });

  it("is written with the device's next own change, whole", async () => {
    const cloud = skippingCloud();
    const { phone } = await twoDevices(cloud);
    await runSync(phone, cloud.backend());
    await study.addTodo(phone, { text: "Noch eine" });
    await runSync(phone, cloud.backend());
    const text = stateOf(cloud, phone)?.text ?? "";
    expect(["Auf dem iPad notiert", "Auf dem iPhone notiert", "Noch eine"].map((one) => text.includes(one))).toEqual([true, true, true]);
  });

  it("is written whole once a file it came from is gone from a complete listing (a folder lost), so no row is left in no file", async () => {
    const cloud = skippingCloud();
    const { phone, pad } = await twoDevices(cloud);
    await runSync(phone, cloud.backend());
    cloud.remove(pad.device.deviceId, STATE_FILE);
    await runSync(phone, cloud.backend());
    expect(stateOf(cloud, phone)?.text ?? "").toContain("Auf dem iPad notiert");
  });

  it.each([
    ["damaged", '{"v":1,"device":'],
    ["in a newer app's format", JSON.stringify({ v: 99, device: "dNewer", rows: [] })],
  ])("is written whole once a file it came from is read again %s: a device of this app reads that row nowhere else", async (_, text) => {
    const cloud = skippingCloud();
    const { phone, pad } = await twoDevices(cloud);
    await runSync(phone, cloud.backend());
    cloud.put(pad.device.deviceId, STATE_FILE, text);
    await runSync(phone, cloud.backend());
    const mac = await device(37);
    await runSync(mac, cloud.backend());
    expect(todos(mac)).toEqual(["Auf dem iPad notiert", "Auf dem iPhone notiert"]);
  });

  it("is written whole after an update that reads the files anew, though a folder it came from was lost before", async () => {
    const cloud = skippingCloud();
    const { phone, pad } = await twoDevices(cloud);
    await runSync(phone, cloud.backend());
    // The iPad's folder is lost while the phone runs an older app; the update reads every file again and so can't tell it is gone.
    cloud.remove(pad.device.deviceId, STATE_FILE);
    await setSync(phone, "sync", { format: SYNC_FORMAT - 1 });
    await runSync(phone, cloud.backend());
    const mac = await device(37);
    await runSync(mac, cloud.backend());
    expect(todos(mac)).toEqual(["Auf dem iPad notiert", "Auf dem iPhone notiert"]);
  });

  it("with a change of this device's own not yet written, writes the state file with both", async () => {
    const cloud = skippingCloud();
    const { phone } = await twoDevices(cloud);
    await study.addTodo(phone, { text: "Noch nicht hochgeladen" });
    await runSync(phone, cloud.backend());
    const text = stateOf(cloud, phone)?.text ?? "";
    expect([text.includes("Auf dem iPad notiert"), text.includes("Noch nicht hochgeladen")]).toEqual([true, true]);
  });
});
