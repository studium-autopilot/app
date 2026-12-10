/**
 * A relay sync's reads end 45 s after it began (`RELAY_TIMING`), and files read in part (a row this app skipped: damaged, or a
 * newer app's) are read again at every sync. Listed first and slow to come, they took the whole 45 s at every sync, and a file
 * listed after them was never read. The files that may hold news are read first now (`SyncBackend.newsFirst`).
 */
import { afterEach, describe, expect, it } from "vitest";
import { encodeStateFile, STATE_FILE } from "@studium-autopilot/core";
import { deriveSpaceKeys, pathIdOf, sealFile, sealName, authorizationOf, type SpaceSecret } from "@studium-autopilot/relay";
import { putFile } from "@studium-autopilot/relay/testing";
import { relayHttp, type RelayFetch } from "../../native/relayHttp";
import { RELAY_TIMING } from "../../state/syncWork";
import type { Runtime } from "../runtime";
import type { SyncBackend } from "../sync/backend";
import { runSync } from "../sync/runSync";
import * as study from "../studyActions";
import { relayKeychain } from "./keychain";
import { relayBackend } from "./relayBackend";
import { closeDevices, relayDevice } from "./testing/relayDevices";
import { relayPlatformForTests as platform, relayWorld, type RelayWorld } from "./testing/relayWorld";

afterEach(closeDevices);

const todos = (rt: Runtime) => rt.user.todos.map((todo) => todo.text).sort();

/** A state file of `device` with one row this app reads and one it skips, put with a member's credential. */
async function putReadInPart(world: RelayWorld, member: Runtime, device: string, text: string): Promise<void> {
  const file = JSON.parse(
    encodeStateFile(device, [{ kind: "todo", key: device, value: JSON.stringify({ id: device, text, done: false, position: 1 }), t: world.clock.now(), device, deleted: false }]).text,
  ) as { rows: unknown[] };
  file.rows.push(["todo"]);
  const space = (await relayKeychain(member.deps.secrets).space()) as SpaceSecret;
  const keys = await deriveSpaceKeys(platform, world.key);
  if (keys.kind !== "ok") throw new Error("keys");
  const ref = { space: space.space, device, name: STATE_FILE };
  const [sealed, named, path] = [await sealFile(platform, keys.keys, ref, JSON.stringify(file)), await sealName(platform, keys.keys, ref), await pathIdOf(platform, keys.keys, device, STATE_FILE)];
  if (sealed.kind !== "sealed" || named.kind !== "sealed" || path.kind !== "ok") throw new Error("sealing");
  const put = await putFile(world.fake.fetch, world.fake.origin, { ...space, authorization: authorizationOf(space) }, path.pathId, sealed.bytes, sealed.bytes.length, named.sealedName);
  expect(put.status).toBe(200);
}

describe("a relay sync's reads within its 45 s", () => {
  it("never let files read in part keep a file listed after them from being read", async () => {
    const world = await relayWorld();
    const phone = await relayDevice(world, 11);
    const pad = await relayDevice(world, 23);
    await study.addTodo(phone.rt, { text: "Telefon" });
    await phone.sync();
    const partial = ["dPart0000001", "dPart0000002", "dPart0000003"];
    for (const [i, device] of partial.entries()) await putReadInPart(world, phone.rt, device, `Teil ${i}`);
    // A slow link: each file read takes 15 s, so a sync reads three; the listing puts the files read in part first.
    const inner = world.fetch();
    const slow: RelayFetch = async (url, init) => {
      if (init.method === "GET" && /\/files\/[\w-]{22}$/.test(url)) world.clock.advance(15_000);
      return inner(url, init);
    };
    const base = relayBackend({ http: relayHttp(world.fake.origin, slow), platform, secrets: pad.rt.deps.secrets, clock: world.clock });
    const rank = (device: string) => (partial.includes(device) ? partial.indexOf(device) : 99);
    const backend: SyncBackend = {
      ...base,
      list: async (since) => {
        const listing = await base.list(since);
        return listing.kind === "listing" ? { ...listing, files: [...listing.files].sort((a, b) => rank(a.device) - rank(b.device)) } : listing;
      },
    };
    const sync = () => runSync(pad.rt, backend, world.clock.now() + (RELAY_TIMING.readsWithinMs ?? 0), "relay");

    await sync();
    expect(todos(pad.rt)).toEqual(["Teil 0", "Teil 1", "Teil 2"]);
    world.clock.advance(60_000);
    await sync();
    expect(todos(pad.rt)).toEqual(["Teil 0", "Teil 1", "Teil 2", "Telefon"]);
  });
});
