/**
 * The relay's refusals as the devices meet them on the HTTP-level fake (docs/relay.md › Budgets and the brake): the brake's step 2
 * (no uploads, the device still receives), step 3 (nothing goes until its time), and a device another one removed, also in the
 * middle of a sync.
 */
import { authorizationOf } from "@studium-autopilot/relay";
import { afterEach, describe, expect, it } from "vitest";
import type { Runtime } from "../runtime";
import * as study from "../studyActions";
import { relayKeychain } from "./keychain";
import { closeDevices, relayDevice } from "./testing/relayDevices";
import { relayWorld } from "./testing/relayWorld";

const HOUR = 3_600_000;

afterEach(closeDevices);

const todos = (rt: Runtime) => rt.user.todos.map((todo) => todo.text).sort();

describe("the relay's brake on the devices", () => {
  it("step 2 (no uploads): a device still receives, uploads nothing more while it holds, and sends its changes after", async () => {
    const world = await relayWorld();
    const phone = await relayDevice(world, 11);
    const pad = await relayDevice(world, 23);
    await study.addTodo(phone.rt, { text: "Vom Telefon" });
    await phone.sync();
    phone.sentSince();
    await world.brake(2);
    await study.addTodo(pad.rt, { text: "Vom iPad" });
    await pad.sync();
    expect(todos(pad.rt)).toEqual(["Vom Telefon", "Vom iPad"]);
    expect(pad.sentSince()).toEqual(["GET /v1/sync/files", "GET /v1/sync/files/:id", "PUT /v1/sync/files/:id"]);
    // Its own problem, not "paused": the device still receives (D628).
    expect([pad.rt.device.relay.problem, pad.rt.device.relay.lastSyncAt]).toEqual(["writes-paused", null]);
    // While it holds, the device lists (a 304), but sends no upload; nor does the phone.
    await pad.sync();
    expect([pad.sentSince(), pad.rt.device.relay.problem]).toEqual([["GET /v1/sync/files"], "writes-paused"]);
    await study.addTodo(phone.rt, { text: "Noch eins vom Telefon" });
    await phone.sync();
    expect([phone.sentSince(), phone.rt.device.relay.problem]).toEqual([["GET /v1/sync/files", "PUT /v1/sync/files/:id"], "writes-paused"]);
    // The next day.
    world.clock.advance(11 * HOUR);
    await world.brake(0);
    await pad.sync();
    expect(pad.sentSince()).toContain("PUT /v1/sync/files/:id");
    expect([pad.rt.device.relay.problem, pad.rt.device.relay.lastSyncAt]).toEqual([null, world.clock.now()]);
    await phone.sync();
    expect(todos(phone.rt)).toEqual(["Noch eins vom Telefon", "Vom Telefon", "Vom iPad"]);
  });

  it("step 3 (off): after one refusal nothing is sent until its retry-after, then the device syncs again", async () => {
    const world = await relayWorld();
    const phone = await relayDevice(world, 11);
    await study.addTodo(phone.rt, { text: "Vom Telefon" });
    await world.brake(3);
    expect(await phone.sync()).toEqual({ kind: "unavailable" });
    expect([phone.sentSince(), phone.rt.device.relay.problem]).toEqual([["GET /v1/sync/files"], "paused"]);
    world.clock.advance(HOUR);
    await phone.sync();
    await phone.sync();
    expect([phone.sentSince(), phone.rt.device.relay.problem]).toEqual([[], "paused"]);
    world.clock.advance(10 * HOUR);
    await world.brake(0);
    await phone.sync();
    expect([phone.sentSince(), phone.rt.device.relay.problem]).toEqual([["GET /v1/sync/files", "PUT /v1/sync/files/:id"], null]);
  });
});

describe("a device another one removed", () => {
  it("says so and sends nothing more with that credential", async () => {
    const world = await relayWorld();
    const phone = await relayDevice(world, 11);
    const pad = await relayDevice(world, 23);
    const padSpace = await relayKeychain(pad.rt.deps.secrets).space();
    const phoneSpace = await relayKeychain(phone.rt.deps.secrets).space();
    const removed = await world.fake.fetch(`${world.fake.origin}/v1/sync/devices/${phoneSpace?.slot}`, { method: "DELETE", headers: { authorization: authorizationOf(padSpace!) } });
    expect(removed.status).toBe(204);
    expect(await phone.sync()).toEqual({ kind: "unavailable" });
    expect([phone.sentSince(), phone.rt.device.relay.problem]).toEqual([["GET /v1/sync/files"], "removed"]);
    await phone.sync();
    expect([phone.sentSince(), phone.rt.device.relay.problem]).toEqual([[], "removed"]);
  });

  it.each(["read", "write"] as const)("says so in the same sync when it is removed between its listing and a %s", async (call) => {
    const world = await relayWorld();
    const phone = await relayDevice(world, 11);
    const pad = await relayDevice(world, 23);
    // A file for the phone to read, or a change of its own to write.
    await study.addTodo(call === "read" ? pad.rt : phone.rt, { text: "Neu" });
    if (call === "read") await pad.sync();
    const padSpace = await relayKeychain(pad.rt.deps.secrets).space();
    const phoneSpace = await relayKeychain(phone.rt.deps.secrets).space();
    // The pad removes the phone right before the phone's first read or write goes out.
    const remove = () => world.fake.fetch(`${world.fake.origin}/v1/sync/devices/${phoneSpace?.slot}`, { method: "DELETE", headers: { authorization: authorizationOf(padSpace!) } });
    const [read, write] = [phone.backend.read.bind(phone.backend), phone.backend.write.bind(phone.backend)];
    if (call === "read") {
      phone.backend.read = async (file, ms) => {
        await remove();
        return read(file, ms);
      };
    } else {
      phone.backend.write = async (device, name, text) => {
        await remove();
        return write(device, name, text);
      };
    }
    phone.sentSince();
    await phone.sync();
    expect([phone.sentSince(), phone.rt.device.relay.problem]).toEqual([["GET /v1/sync/files", call === "read" ? "GET /v1/sync/files/:id" : "PUT /v1/sync/files/:id"], "removed"]);
  });
});
