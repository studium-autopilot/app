/**
 * A file on the relay whose body doesn't open (changed bytes, sealed for another place, an envelope this app doesn't know: anyone
 * with a device's credential, or the server, can put such bytes under its name). It counts as read at its version, as a file whose
 * text this app can't read does (docs/sync.md › Files): its own device writes it again, whole, and the others don't fetch it at
 * every sync. Before, the bytes were taken for a file that didn't come: its device never wrote again and showed no problem, and
 * every other device downloaded the bad file at every sync. A body cut on the way, or one the platform failed to open once, is no
 * such body: it is read again (`opening.ts`), where it had been marked read and its rows kept away until the file changed.
 */
import { afterEach, describe, expect, it } from "vitest";
import { STATE_FILE } from "@studium-autopilot/core";
import { deriveSpaceKeys, pathIdOf, sealName, type RelayPlatform, authorizationOf, type SpaceSecret } from "@studium-autopilot/relay";
import { putFile, sealedBytes } from "@studium-autopilot/relay/testing";
import { relayHttp, type RelayFetch } from "../../native/relayHttp";
import type { Runtime } from "../runtime";
import { markOf } from "../sync/syncFiles";
import * as study from "../studyActions";
import { relayKeychain } from "./keychain";
import { relayBackend } from "./relayBackend";
import { closeDevices, relayDevice, type RelayDevice } from "./testing/relayDevices";
import { relayPlatformForTests, relayWorld, type RelayWorld } from "./testing/relayWorld";

afterEach(closeDevices);

const todos = (rt: Runtime) => rt.user.todos.map((todo) => todo.text).sort();

/** Bytes that don't open, put at a device's file under its sealed name with its credential, so every device lists it as that file. */
async function putUnreadable(world: RelayWorld, rt: Runtime, name: string): Promise<void> {
  const space = (await relayKeychain(rt.deps.secrets).space()) as SpaceSecret;
  const keys = await deriveSpaceKeys(relayPlatformForTests, world.key);
  if (keys.kind !== "ok") throw new Error("keys");
  const me = rt.device.deviceId;
  const path = await pathIdOf(relayPlatformForTests, keys.keys, me, name);
  const sealed = await sealName(relayPlatformForTests, keys.keys, { space: space.space, device: me, name });
  if (path.kind !== "ok" || sealed.kind !== "sealed") throw new Error("sealing");
  // The envelope's known first byte: bytes that start otherwise are a newer app's (`opening.ts`).
  const bytes = sealedBytes(1);
  bytes[0] = 1;
  const put = await putFile(world.fake.fetch, world.fake.origin, { ...space, authorization: authorizationOf(space) }, path.pathId, bytes, bytes.length, sealed.sealedName);
  expect(put.status).toBe(200);
}

async function twoDevices() {
  const world = await relayWorld();
  const phone = await relayDevice(world, 11);
  const pad = await relayDevice(world, 23);
  await study.addTodo(phone.rt, { text: "Vorher" });
  await phone.sync();
  return { world, phone, pad };
}

function rewire(world: RelayWorld, device: RelayDevice, fetch: RelayFetch, platform: RelayPlatform = relayPlatformForTests): void {
  device.backend = relayBackend({ http: relayHttp(world.fake.origin, fetch), platform, secrets: device.rt.deps.secrets, clock: world.clock });
}

/** `inner`, but the first file body comes cut in half and ends without an error, its `Content-Length` the whole one's or none. */
function cutOnce(inner: RelayFetch, declared: boolean): RelayFetch {
  let left = 1;
  return async (url, init) => {
    const response = await inner(url, init);
    if (init.method !== "GET" || !/\/files\/[\w-]{22}$/.test(url) || response.status !== 200 || left-- <= 0) return response;
    const whole = new Uint8Array(await response.arrayBuffer());
    const half = whole.slice(0, Math.floor(whole.length / 2));
    let reads = 0;
    return {
      status: 200,
      url: response.url,
      headers: { get: (name: string) => (name.toLowerCase() === "content-length" ? (declared ? String(whole.length) : null) : response.headers.get(name)) },
      body: { getReader: () => ({ read: async () => (reads++ === 0 ? { done: false, value: half } : { done: true }), cancel: async () => undefined }) },
      arrayBuffer: async () => half.buffer,
    };
  };
}

describe("a file on the relay whose body doesn't open", () => {
  it("counts as read: the others fetch it once, its device writes its state whole again, and every device syncs on", async () => {
    const world = await relayWorld();
    const phone = await relayDevice(world, 11);
    const pad = await relayDevice(world, 23);
    await study.addTodo(phone.rt, { text: "Vorher" });
    await phone.sync();
    await pad.sync();
    expect(todos(pad.rt)).toEqual(["Vorher"]);
    await putUnreadable(world, phone.rt, "state.json");
    phone.sentSince();
    pad.sentSince();
    world.clock.advance(60_000);

    // The pad reads the bad file once and marks it read (its own file, written at its first sync, carries the phone's row).
    await pad.sync();
    await pad.sync();
    expect(pad.sentSince()).toEqual(["GET /v1/sync/files", "GET /v1/sync/files/:id", "GET /v1/sync/files"]);
    expect([pad.rt.device.relay.problem, pad.rt.device.relay.lastSyncAt]).toEqual([null, world.clock.now()]);

    // The phone reads its own bad file (and the pad's new one) once, and writes its state over it at once.
    await study.addTodo(phone.rt, { text: "Nachher" });
    await phone.sync();
    await phone.sync();
    expect(phone.sentSince()).toEqual(["GET /v1/sync/files", "GET /v1/sync/files/:id", "GET /v1/sync/files/:id", "PUT /v1/sync/files/:id", "GET /v1/sync/files"]);
    expect([phone.rt.device.relay.problem, phone.rt.device.relay.lastSyncAt]).toEqual([null, world.clock.now()]);

    world.clock.advance(60_000);
    await pad.sync();
    expect(pad.sentSince()).toEqual(["GET /v1/sync/files", "GET /v1/sync/files/:id"]);
    expect([todos(pad.rt), pad.rt.device.relay.lastSyncAt]).toEqual([["Nachher", "Vorher"], world.clock.now()]);
  });

  it.each([
    ["ends cleanly before its Content-Length", true],
    ["ends cleanly, without a Content-Length", false],
  ])("isn't read when it %s: the next sync brings its rows", async (_, declared) => {
    const { world, phone, pad } = await twoDevices();
    rewire(world, pad, cutOnce(world.fetch(), declared));
    await pad.sync();
    expect([todos(pad.rt), pad.rt.device.relay.read[markOf({ device: phone.rt.device.deviceId, name: STATE_FILE })]]).toEqual([[], undefined]);
    await pad.sync();
    expect(todos(pad.rt)).toEqual(["Vorher"]);
  });

  it("isn't counted read when the platform failed once on it (expo-crypto's errors read as a failed tag)", async () => {
    const { world, phone, pad } = await twoDevices();
    let failures = 1;
    rewire(world, pad, world.fetch(), {
      ...relayPlatformForTests,
      crypto: {
        ...relayPlatformForTests.crypto,
        aesGcmDecrypt: async (key, iv, data, aad) => {
          const file = new TextDecoder().decode(aad).startsWith("studium-autopilot relay file v1");
          return file && failures-- > 0 ? null : relayPlatformForTests.crypto.aesGcmDecrypt(key, iv, data, aad);
        },
      },
    });
    await pad.sync();
    expect(todos(pad.rt)).toEqual(["Vorher"]);
    expect(pad.rt.device.relay.read[markOf({ device: phone.rt.device.deviceId, name: STATE_FILE })]).toBeDefined();
  });

  it("is written whole by its device even when nothing of its own changed", async () => {
    const world = await relayWorld();
    const phone = await relayDevice(world, 11);
    const pad = await relayDevice(world, 23);
    await study.addTodo(phone.rt, { text: "Vorher" });
    await phone.sync();
    await putUnreadable(world, phone.rt, "state.json");
    phone.sentSince();
    await phone.sync();
    expect(phone.sentSince()).toEqual(["GET /v1/sync/files", "GET /v1/sync/files/:id", "PUT /v1/sync/files/:id"]);
    // A new device gets the phone's rows from the phone's file.
    await pad.sync();
    expect(todos(pad.rt)).toEqual(["Vorher"]);
  });
});
