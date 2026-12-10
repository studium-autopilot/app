/**
 * R3a review round 2: a row bridged into one backend by one device, whose author still has an older state file there. iCloud
 * writes after every merge; the relay leaves a merge of rows its files carry unwritten, so there the row rests on the right file.
 */
import { afterEach, describe, expect, it } from "vitest";
import { STATE_FILE, type Clock } from "@studium-autopilot/core";
import type { Runtime } from "../runtime";
import * as study from "../studyActions";
import { memoryCloud, type MemoryCloud } from "./memoryCloud";
import { runSync, setSync } from "./runSync";
import { closeRuntime, raceDevice } from "./testing/hookedRuntime";

const T0 = Date.UTC(2026, 10, 16, 13, 0);
const clock: Clock = { now: () => T0 };

const runtimes: Runtime[] = [];
afterEach(async () => {
  for (const rt of runtimes.splice(0)) await closeRuntime(rt);
});

async function device(seed: number, relayOn = false): Promise<Runtime> {
  const { rt } = await raceDevice(seed, clock);
  runtimes.push(rt);
  if (relayOn) await setSync(rt, "relay", { on: true });
  return rt;
}

const todos = (rt: Runtime) => rt.user.todos.map((todo) => todo.text).sort();
const stateOf = (cloud: MemoryCloud, rt: Runtime) => cloud.files.get(`${rt.device.deviceId}/${STATE_FILE}`)?.text ?? "";

describe("R3a review 2: bridged rows", () => {
  it("M2-3: a row bridged by a device whose iCloud file then goes back reaches a new device, its author's iCloud file being older", async () => {
    const icloud = memoryCloud("icloud-1");
    const relay = memoryCloud("space-1", { sequenced: true, skipEchoWrites: true });
    const mac = await device(37, true);
    const phone = await device(11, true);
    const pad = await device(23);
    await study.addTodo(mac, { text: "Mac 0" });
    await study.addTodo(phone, { text: "Telefon 0" });
    await study.addTodo(pad, { text: "iPad 0" });
    for (let round = 0; round < 2; round++) {
      await runSync(mac, icloud.backend());
      await runSync(mac, relay.backend(), null, "relay");
      await runSync(phone, icloud.backend());
      await runSync(phone, relay.backend(), null, "relay");
      await runSync(pad, icloud.backend());
    }
    const phoneBefore = stateOf(icloud, phone);
    // The student turns iCloud off for the app on the Mac; its old folder stays. The Mac goes on through the relay.
    await setSync(mac, "sync", { on: false });
    await study.addTodo(mac, { text: "Vom Mac, nur über den Server" });
    await runSync(mac, relay.backend(), null, "relay");
    // The phone bridges it into iCloud; the iPad takes it from the phone's file.
    await runSync(phone, relay.backend(), null, "relay");
    await runSync(phone, icloud.backend());
    expect(stateOf(icloud, phone)).toContain("nur über den Server");
    await runSync(pad, icloud.backend());
    // The phone's Quick Start clone (from before) wins in iCloud; the old phone is erased.
    icloud.put(phone.device.deviceId, STATE_FILE, phoneBefore);
    await runSync(pad, icloud.backend());
    const fresh = await device(41);
    await runSync(fresh, icloud.backend());
    expect(todos(fresh)).toContain("Vom Mac, nur über den Server");
  });

  it("M2-3 on the relay: a row bridged by a device whose relay file then goes back reaches a new device, its author's relay file being older", async () => {
    const icloud = memoryCloud("icloud-1");
    const relay = memoryCloud("space-1", { sequenced: true, skipEchoWrites: true });
    const viaRelay = (rt: Runtime) => runSync(rt, relay.backend(), null, "relay");
    const mac = await device(37, true);
    const phone = await device(11, true);
    const pad = await device(23, true);
    await setSync(pad, "sync", { on: false });
    await study.addTodo(mac, { text: "Mac 0" });
    await study.addTodo(phone, { text: "Telefon 0" });
    await study.addTodo(pad, { text: "iPad 0" });
    for (let round = 0; round < 2; round++) {
      await runSync(mac, icloud.backend());
      await viaRelay(mac);
      await runSync(phone, icloud.backend());
      await viaRelay(phone);
      await viaRelay(pad);
    }
    const phoneBefore = stateOf(relay, phone);
    // The student turns the relay off on the Mac; its old folder there stays. The Mac goes on through iCloud.
    await setSync(mac, "relay", { on: false });
    await study.addTodo(mac, { text: "Vom Mac, nur über iCloud" });
    await runSync(mac, icloud.backend());
    // The phone bridges it into the relay; the iPad takes it from the phone's file there.
    await runSync(phone, icloud.backend());
    await viaRelay(phone);
    expect(stateOf(relay, phone)).toContain("nur über iCloud");
    await viaRelay(pad);
    // The phone's Quick Start clone (from before) wins on the relay; the old phone is erased.
    relay.put(phone.device.deviceId, STATE_FILE, phoneBefore);
    await viaRelay(pad);
    const fresh = await device(41, true);
    await viaRelay(fresh);
    expect(todos(fresh)).toContain("Vom Mac, nur über iCloud");
  });
});
