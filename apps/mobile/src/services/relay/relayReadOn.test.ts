/**
 * A relay sync reads on after a read that didn't come (docs/sync.md › Timing): the server lists files in the same order every time,
 * so a file whose read never comes in time (too big for the link, the server failing on that object) would otherwise come first
 * at every sync and keep every file listed after it from ever being read.
 */
import { afterEach, describe, expect, it } from "vitest";
import { encodeStateFile, STATE_FILE, type SyncRow } from "@studium-autopilot/core";
import { deriveSpaceKeys, pathIdOf, sealFile, sealName, type SpaceKeys, authorizationOf, type SpaceSecret } from "@studium-autopilot/relay";
import { putFile } from "@studium-autopilot/relay/testing";
import { relayHttp, type RelayFetch } from "../../native/relayHttp";
import { RELAY_TIMING } from "../../state/syncWork";
import type { Runtime } from "../runtime";
import type { SyncBackend } from "../sync/backend";
import { runSync } from "../sync/runSync";
import * as study from "../studyActions";
import { relayKeychain } from "./keychain";
import { relayBackend } from "./relayBackend";
import { closeDevices, relayDevice, type RelayDevice } from "./testing/relayDevices";
import { relayPlatformForTests as platform, relayWorld, type RelayWorld } from "./testing/relayWorld";

afterEach(closeDevices);

const todos = (rt: Runtime) => rt.user.todos.map((todo) => todo.text).sort();
const FILE_GET = /\/v1\/sync\/files\/([\w-]{22})$/;

const todoRow = (device: string, key: string, text: string, t: number): SyncRow => ({
  kind: "todo", key, value: JSON.stringify({ id: key, text, done: false, position: 1 }), t, device, deleted: false,
});

async function spaceKeys(world: RelayWorld): Promise<SpaceKeys> {
  const keys = await deriveSpaceKeys(platform, world.key);
  if (keys.kind !== "ok") throw new Error("keys");
  return keys.keys;
}

/** A state file of `device` with `text`, put with a member's credential; its pathId. */
async function putState(world: RelayWorld, member: Runtime, device: string, text: string): Promise<string> {
  const space = (await relayKeychain(member.deps.secrets).space()) as SpaceSecret;
  const keys = await spaceKeys(world);
  const ref = { space: space.space, device, name: STATE_FILE };
  const [sealed, named, path] = [await sealFile(platform, keys, ref, text), await sealName(platform, keys, ref), await pathIdOf(platform, keys, device, STATE_FILE)];
  if (sealed.kind !== "sealed" || named.kind !== "sealed" || path.kind !== "ok") throw new Error("sealing");
  const put = await putFile(world.fake.fetch, world.fake.origin, { ...space, authorization: authorizationOf(space) }, path.pathId, sealed.bytes, sealed.bytes.length, named.sealedName);
  expect(put.status).toBe(200);
  return path.pathId;
}

/** The pad's backend over `fetch`, its listing in the order `rank` gives (the server's is stable; this picks which one). */
function rewire(world: RelayWorld, pad: RelayDevice, fetch: RelayFetch, rank: (device: string) => number): void {
  const base = relayBackend({ http: relayHttp(world.fake.origin, fetch), platform, secrets: pad.rt.deps.secrets, clock: world.clock });
  pad.backend = {
    ...base,
    list: async (since) => {
      const listing = await base.list(since);
      return listing.kind === "listing" ? { ...listing, files: [...listing.files].sort((a, b) => rank(a.device) - rank(b.device)) } : listing;
    },
  } satisfies SyncBackend;
}

const timedSync = (device: RelayDevice, world: RelayWorld) => runSync(device.rt, device.backend, world.clock.now() + (RELAY_TIMING.readsWithinMs ?? 0), "relay");

async function phoneAndPad() {
  const world = await relayWorld();
  const phone = await relayDevice(world, 11);
  const pad = await relayDevice(world, 23);
  await study.addTodo(phone.rt, { text: "Telefon" });
  await phone.sync();
  return { world, phone, pad };
}

describe("a relay sync's read that doesn't come in time", () => {
  it("doesn't keep the files listed after it from being read: the sync reads on within its 45 s", async () => {
    const { world, phone, pad } = await phoneAndPad();
    const big = "dBig00000001";
    const bigPath = await putState(world, phone.rt, big, encodeStateFile(big, [todoRow(big, "b", "Groß", world.clock.now())]).text);
    const inner = world.fetch();
    let bigReads = 0;
    let otherReads = 0;
    const slow: RelayFetch = async (url, init) => {
      const get = init.method === "GET" ? FILE_GET.exec(url) : null;
      if (get?.[1] === bigPath) {
        bigReads++;
        // Its 20 s pass without the body (a slow link for its size, or the server failing on that object).
        world.clock.advance(20_000);
        throw new Error("timed out");
      }
      if (get) otherReads++;
      return inner(url, init);
    };
    rewire(world, pad, slow, (device) => (device === big ? 0 : 99));
    for (let round = 0; round < 6; round++) {
      world.clock.advance(60_000);
      await timedSync(pad, world);
    }
    // The big file is tried at every sync; the phone's state file, listed after it, is read at the first and kept.
    expect({ bigReads, otherReads, telefon: todos(pad.rt).includes("Telefon") }).toEqual({ bigReads: 6, otherReads: 1, telefon: true });
  });
});
