import { afterEach, describe, expect, it } from "vitest";
import { STATE_FILE, type Clock } from "@studium-autopilot/core";
import type { Runtime } from "../runtime";
import * as study from "../studyActions";
import type { SyncBackend } from "./backend";
import { memoryCloud, type MemoryCloud } from "./memoryCloud";
import { runSync, setSync } from "./runSync";
import { closeRuntime, raceDevice, type RaceDevice } from "./testing/hookedRuntime";
import { recording } from "./testing/recording";

const T0 = Date.UTC(2026, 10, 16, 13, 0);
const clock: Clock = { now: () => T0 };

const runtimes: Runtime[] = [];
afterEach(async () => {
  for (const rt of runtimes.splice(0)) await closeRuntime(rt);
});

async function race(seed: number, relayOn = false): Promise<RaceDevice> {
  const one = await raceDevice(seed, clock);
  runtimes.push(one.rt);
  if (relayOn) await setSync(one.rt, "relay", { on: true });
  return one;
}
const device = async (seed: number, relayOn = false) => (await race(seed, relayOn)).rt;

/**
 * The covered state is the relay's only (`SyncBackend.skipEchoWrites`): the cases of one cloud run on a backend that skips echo
 * writes as the relay does; with two, iCloud writes after every merge and the relay skips.
 */
const skippingCloud = () => memoryCloud("account-1", { skipEchoWrites: true });
const todos = (rt: Runtime) => rt.user.todos.map((todo) => todo.text).sort();
const stateOf = (cloud: MemoryCloud, rt: Runtime) => cloud.files.get(`${rt.device.deviceId}/${STATE_FILE}`)?.text ?? "";
const viaRelay = (rt: Runtime, backend: SyncBackend) => runSync(rt, backend, null, "relay");

describe("R3a review: rows reach every device that syncs later", () => {
  it("a folder lost while one of this device's own files is pending: the rows it covered still reach a new device", async () => {
    const cloud = skippingCloud();
    const phone = await device(11);
    const pad = await device(23);
    await study.addTodo(phone, { text: "Auf dem iPhone notiert" });
    await runSync(phone, cloud.backend());
    await runSync(phone, cloud.backend());
    await study.addTodo(pad, { text: "Auf dem iPad notiert" });
    await runSync(pad, cloud.backend());
    // The phone merges the iPad's row and covers it (no write).
    await runSync(phone, cloud.backend());
    expect(stateOf(cloud, phone)).not.toContain("Auf dem iPad notiert");
    const me = phone.device.deviceId;
    // The phone's own state file at a version it hasn't read (as after an own write, which iCloud reads back once), whose bytes
    // don't come in this sync (the background task's time used up); meanwhile the iPad's folder is lost and the iPad is gone.
    cloud.put(me, STATE_FILE, stateOf(cloud, phone));
    cloud.remove(pad.device.deviceId, STATE_FILE);
    await runSync(phone, cloud.backend({ pending: (file) => file.device === me }));
    await runSync(phone, cloud.backend());
    const mac = await device(37);
    await runSync(mac, cloud.backend());
    expect(todos(mac)).toEqual(["Auf dem iPad notiert", "Auf dem iPhone notiert"]);
  });

  it("one id on two iPads: the clone's older state file replaces the one whose row this device covered", async () => {
    const cloud = skippingCloud();
    const phone = await device(11);
    const pad = await device(23);
    await study.addTodo(phone, { text: "Auf dem iPhone notiert" });
    await runSync(phone, cloud.backend());
    await runSync(phone, cloud.backend());
    await study.addTodo(pad, { text: "Vor der Übertragung" });
    await runSync(pad, cloud.backend());
    const beforeTransfer = stateOf(cloud, pad);
    await runSync(phone, cloud.backend());
    // After the Quick Start the old iPad adds a row and syncs; the phone merges it, covered.
    await study.addTodo(pad, { text: "Auf dem alten iPad, nach der Übertragung" });
    await runSync(pad, cloud.backend());
    await runSync(phone, cloud.backend());
    expect(stateOf(cloud, phone)).not.toContain("nach der Übertragung");
    // The new iPad (same id, the database as it was) wrote at the same moment and iCloud kept its version; the old iPad is erased.
    cloud.put(pad.device.deviceId, STATE_FILE, beforeTransfer);
    await runSync(phone, cloud.backend());
    const mac = await device(37);
    await runSync(mac, cloud.backend());
    expect(todos(mac)).toContain("Auf dem alten iPad, nach der Übertragung");
  });

  it("the profile merged field by field: both devices converge and the writes stop", async () => {
    const cloud = skippingCloud();
    const phone = await device(11);
    const pad = await device(23);
    await study.writeProfile(phone, { studyStart: "WS 2025/26", track: "economics", leaveSemesters: [], onboarded: true }, "firstStart");
    await runSync(phone, cloud.backend());
    await runSync(pad, cloud.backend());
    await runSync(phone, cloud.backend());
    // Offline, each edits another field.
    await study.writeProfile(phone, { targetGrade: 1.7 }, "edit");
    await study.writeProfile(pad, { firstName: "Alex" }, "edit");
    const phoneSide = recording(cloud.backend());
    const padSide = recording(cloud.backend());
    for (let round = 0; round < 4; round++) {
      await runSync(phone, phoneSide);
      await runSync(pad, padSide);
    }
    expect([phone.user.profile.targetGrade, phone.user.profile.firstName]).toEqual([1.7, "Alex"]);
    expect([pad.user.profile.targetGrade, pad.user.profile.firstName]).toEqual([1.7, "Alex"]);
    phoneSide.clear();
    padSide.clear();
    await runSync(phone, phoneSide);
    await runSync(pad, padSide);
    expect([phoneSide.recorded.writes, padSide.recorded.writes]).toEqual([[], []]);
    const mac = await device(37);
    await runSync(mac, cloud.backend());
    expect([mac.user.profile.targetGrade, mac.user.profile.firstName]).toEqual([1.7, "Alex"]);
  });

  it("three devices on two backends, with a failed write after the merge and a sync killed before its marks: all converge", async () => {
    const icloud = memoryCloud("icloud-1");
    const relay = memoryCloud("space-1", { sequenced: true, skipEchoWrites: true });
    const phone = await device(11, true);
    const pad = await device(23);
    const pc = await device(37, true);
    await study.addTodo(phone, { text: "Telefon 1" });
    await runSync(phone, icloud.backend());
    await viaRelay(phone, relay.backend());
    await study.addTodo(pad, { text: "iPad 1" });
    await runSync(pad, icloud.backend());
    await study.addTodo(pc, { text: "PC 1" });
    await viaRelay(pc, relay.backend());

    // The phone's iCloud write fails after its merge.
    const failing: SyncBackend = { ...icloud.backend(), write: async () => ({ kind: "failed" }) };
    await runSync(phone, failing);
    // The phone's relay sync is killed between its merge and its marks.
    const killed: SyncBackend = { ...relay.backend(), write: async () => { throw new Error("killed"); } };
    await expect(viaRelay(phone, killed)).rejects.toThrow("killed");
    await study.addTodo(pc, { text: "PC 2" });
    await viaRelay(pc, relay.backend());
    await study.addTodo(pad, { text: "iPad 2" });
    await runSync(pad, icloud.backend());

    for (let round = 0; round < 2; round++) {
      await runSync(phone, icloud.backend());
      await viaRelay(phone, relay.backend());
      await runSync(pad, icloud.backend());
      await viaRelay(pc, relay.backend());
    }
    const all = ["PC 1", "PC 2", "Telefon 1", "iPad 1", "iPad 2"];
    expect([todos(phone), todos(pad), todos(pc)]).toEqual([all, all, all]);
    // New devices, one on each backend only.
    const macOnICloud = await device(41);
    await runSync(macOnICloud, icloud.backend());
    const macOnRelay = await device(43, true);
    await viaRelay(macOnRelay, relay.backend());
    expect([todos(macOnICloud), todos(macOnRelay)]).toEqual([all, all]);
  });

  it("a row one backend brought bridges even when the other backend's sync merges a row of its own in the same sync", async () => {
    const icloud = memoryCloud("icloud-1");
    const relay = memoryCloud("space-1", { sequenced: true, skipEchoWrites: true });
    const phone = await device(11, true);
    const pad = await device(23);
    const pc = await device(37, true);
    await study.addTodo(phone, { text: "Telefon" });
    await runSync(phone, icloud.backend());
    await runSync(phone, icloud.backend());
    await viaRelay(phone, relay.backend());
    await study.addTodo(pad, { text: "Nur über iCloud" });
    await runSync(pad, icloud.backend());
    await study.addTodo(pc, { text: "Nur über den Server" });
    await viaRelay(pc, relay.backend());
    // iCloud's sync merges the iPad's row; the relay's then merges the PC's and must still send the iPad's up, which the relay's
    // files don't carry.
    await runSync(phone, icloud.backend());
    await viaRelay(phone, relay.backend());
    await viaRelay(pc, relay.backend());
    expect(todos(pc)).toEqual(["Nur über den Server", "Nur über iCloud", "Telefon"]);
  });

  it("a device that only ever merges passes nothing on twice and a new device still gets every row", async () => {
    const relay = memoryCloud("space-1", { sequenced: true, skipEchoWrites: true });
    const phone = await device(11, true);
    const watcher = await device(23, true);
    const watching = recording(relay.backend());
    for (let i = 0; i < 4; i++) {
      await study.addTodo(phone, { text: `Telefon ${i}` });
      await viaRelay(phone, relay.backend());
      await viaRelay(watcher, watching);
    }
    // Its first merge into an empty database writes once; every later merge is covered.
    expect(watching.recorded.writes.filter((one) => one.endsWith(STATE_FILE)).length).toBeLessThanOrEqual(1);
    const mac = await device(37, true);
    await viaRelay(mac, relay.backend());
    expect(todos(mac)).toEqual(["Telefon 0", "Telefon 1", "Telefon 2", "Telefon 3"]);
  });

  it("an edit queued while the merge runs is written, by this sync or the next", async () => {
    const cloud = skippingCloud();
    const phoneRace = await race(11);
    const phone = phoneRace.rt;
    const pad = await device(23);
    await study.addTodo(phone, { text: "Auf dem iPhone notiert" });
    await runSync(phone, cloud.backend());
    await runSync(phone, cloud.backend());
    await study.addTodo(pad, { text: "Auf dem iPad notiert" });
    await runSync(pad, cloud.backend());
    let editing: Promise<void> | null = null;
    phoneRace.hooks.onTransaction = () => {
      editing = study.addTodo(phone, { text: "Während der Zusammenführung" });
    };
    await runSync(phone, cloud.backend());
    await editing;
    await runSync(phone, cloud.backend());
    const mac = await device(37);
    await runSync(mac, cloud.backend());
    expect(todos(mac)).toEqual(["Auf dem iPad notiert", "Auf dem iPhone notiert", "Während der Zusammenführung"]);
  });
});
