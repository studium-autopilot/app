/**
 * The cross-platform matrix, app versions (the design's §5.13 and §5.15). An older app (`Device.older`: no carrying, and the
 * listing filter of a shipped sync build, `testing/oldReader.ts`) on a device that syncs through one backend reads what the other
 * kinds wrote without a problem, and skips the carriers' copies silently: it receives the ratings of the devices on the other
 * backend, which the device on both carries to it, once it is updated; nothing it writes shrinks a copy.
 * And a file in a newer app's format, written by any kind, is left unread wherever it is read, with `newer-app`, and overwritten
 * by nobody, while the rest syncs on: a `{"v":2}` file, and on the relay an envelope whose first byte this app doesn't know.
 */
import { describe, expect, it } from "vitest";
import { eventFileName, eventMonth } from "@studium-autopilot/core";
import { authorizationOf, deriveSpaceKeys, pathIdOf, sealFile, sealName } from "@studium-autopilot/relay";
import { putFile } from "@studium-autopilot/relay/testing";
import { allEvents } from "../../../data/learningRepo";
import { rateCard } from "../../learningLog";
import { relayKeychain } from "../../relay/keychain";
import { relayPlatformForTests } from "../../relay/testing/relayWorld";
import { runSync, setSync } from "../runSync";
import { markOf } from "../syncFiles";
import { converge, edit } from "./testing/converge";
import { copiesOf, counted, icloudFiles, relayFiles, type BackendFile } from "./testing/files";
import { ALL_KINDS, fleet, KINDS, type Device, type DeviceKind, type Fleet } from "./testing/fleet";
import { asOldReader } from "./testing/oldReader";
import { gather, madeBy, play, sameRows, share, type Played } from "./testing/scenario";

const HOUR = 3_600_000;
import { because, target } from "./testing/units";

/** The older devices' updates: each makes its device sync as this app does. */
const updates = new Map<Device, () => Promise<void>>();

/**
 * `f` with its older devices (`Device.older`) syncing as a shipped app before carrying: through the same backends, reading as its
 * listing filter did (`asOldReader`), never writing another device's folder (`runSync`'s `carry`).
 */
function olderApps(f: Fleet): Fleet {
  const add = f.add;
  f.add = async (kind, options) => {
    const device = await add(kind, options);
    if (!device.older) return device;
    const icloud = asOldReader(f.icloud.backend({ online: () => device.online }));
    const updated = device.sync;
    device.sync = async () => ({
      ...(KINDS[kind].icloud ? { sync: await runSync(device.rt, icloud, null, "sync", { carry: false }) } : {}),
      ...(KINDS[kind].relay && device.rt.deps.relay ? { relay: await runSync(device.rt, asOldReader(device.rt.deps.relay), null, "relay", { carry: false }) } : {}),
    });
    // The filter stands in for the older reader's skip, which left the listing whole: the listing a relay device keeps for its
    // next request (`listed`) held the copies, unread. The update forgets the filtered one, so its next listing has them too.
    updates.set(device, async () => {
      device.sync = updated;
      device.older = false;
      await setSync(device.rt, "relay", { listed: null });
    });
    return device;
  };
  return f;
}

/**
 * `text` sealed into `writer`'s file `name` as a newer app would: an envelope whose first byte is 2. Returns its path on the
 * relay, whose version shows whether anyone wrote over it.
 */
async function putNewerEnvelope(f: Fleet, writer: Device, name: string, text: string): Promise<string> {
  const platform = relayPlatformForTests;
  const space = await relayKeychain(writer.rt.deps.secrets).space();
  const keys = space ? await deriveSpaceKeys(platform, space.key) : null;
  if (!space || keys?.kind !== "ok") throw new Error(`${writer.name} holds no space`);
  const ref = { space: space.space, device: writer.rt.device.deviceId, name };
  const [sealed, path, sealedName] = [await sealFile(platform, keys.keys, ref, text), await pathIdOf(platform, keys.keys, ref.device, name), await sealName(platform, keys.keys, ref)];
  if (sealed.kind !== "sealed" || path.kind !== "ok" || sealedName.kind !== "sealed") throw new Error("sealing");
  const bytes = sealed.bytes.slice();
  bytes[0] = 2;
  const put = await putFile(f.world.fake.fetch, f.world.fake.origin, { ...space, authorization: authorizationOf(space) }, path.pathId, bytes, bytes.length, sealedName.sealedName);
  expect(put.status).toBe(200);
  return path.pathId;
}

const versionAt = async (f: Fleet, path: string) => (await f.world.fake.rows<{ version: number }>("SELECT version FROM relay_file WHERE path = ?1", path))[0]?.version;

async function within<T>(f: Fleet, body: (f: Fleet) => Promise<T>): Promise<T> {
  try {
    return await body(f);
  } finally {
    await f.close();
  }
}

for (const older of ["ipad-icloud", "android"] as const) {
  const far: DeviceKind = older === "ipad-icloud" ? "android" : "ipad-icloud";
  describe(`an older app on the ${KINDS[older].name}, with an iPhone on both and the ${KINDS[far].name}`, () => {
    let run: { played: Played; problems: (string | null)[]; complete: boolean; received: string[]; farFolder: BackendFile[]; farMissing: number } | null = null;

    it("reads what every kind wrote: every row, no problem, no `newer-app` and a complete sync, the carriers' copies skipped", async () => {
      run = await within(olderApps(await fleet({ older: [older] })), async (f) => {
        const played = await play(f, ["iphone-both", older, far]);
        const device = f.devices.find((one) => one.older)!;
        // The older device rates once more and syncs: it writes its own files again.
        await edit(device, 3);
        await converge(f);
        const key = KINDS[older].icloud ? "sync" : "relay";
        const state = { problems: [device.rt.device[key].problem], complete: device.rt.device[key].lastSyncAt !== null };
        // Updated, it reads the copies.
        await updates.get(device)!();
        await converge(f);
        const farDevice = f.devices.find((one) => one.kind === far)!;
        const files = KINDS[older].icloud ? icloudFiles(f) : await relayFiles(device);
        const farEvents = (await allEvents(farDevice.rt.db)).filter((event) => event.device === farDevice.rt.device.deviceId);
        const farFolder = files.filter((file) => file.device === farDevice.rt.device.deviceId);
        return {
          played,
          ...state,
          received: (await allEvents(device.rt.db)).map((event) => event.id),
          farFolder,
          farMissing: counted(copiesOf(farFolder, farEvents)).missing,
        };
      });
      sameRows(run.played);
      expect([run.problems, run.complete]).toEqual([run.problems.map(() => null), true]);
    });

    it(`receives none of the ${KINDS[far].name}'s ratings from the copies until it is updated`, () => {
      const holds = new Set(run!.played.end.held.get(KINDS[older].label)!.events);
      const theirs = madeBy(run!.played, KINDS[far].label);
      expect(theirs.length).toBeGreaterThan(0);
      expect(theirs.filter((id) => holds.has(id))).toEqual([]);
    });

    target(["U-carry"], `once updated, receives the ${KINDS[far].name}'s ratings, which the iPhone carries to it`, () => {
      const holds = new Set(run!.received);
      const missing = madeBy(run!.played, KINDS[far].label).filter((id) => !holds.has(id));
      expect(missing, because(["U-carry"], `the ${KINDS[far].name}'s ratings the updated app lacks`)).toEqual([]);
    });

    target(["U-carry"], `after it wrote again, its backend still holds every rating of the ${KINDS[far].name} in that device's folder`, () => {
      expect(run!.farFolder.length, because(["U-carry"], `the ${KINDS[far].name}'s folder on the older app's backend`)).toBeGreaterThan(0);
      expect(run!.farMissing, because(["U-carry"], "ratings missing from the carried files")).toBe(0);
    });
  });
}

describe("a file in a newer app's format", () => {
  for (const writer of ALL_KINDS) {
    it(`written by the ${KINDS[writer].name} into its folder: left unread with \`newer-app\` wherever read, overwritten by nobody`, async () => {
      await within(await fleet(), async (f) => {
        await gather(f, ALL_KINDS);
        const newer = f.devices.find((device) => device.kind === writer)!;
        const id = newer.rt.device.deviceId;
        const text = '{"v":2}\n{"from":"a newer app"}\n';
        if (KINDS[writer].icloud) f.icloud.put(id, "learning-2026-12.jsonl", text);
        if (KINDS[writer].relay) expect((await newer.rt.deps.relay!.write(id, "learning-2026-12.jsonl", text)).kind).toBe("ok");
        const others = f.devices.filter((device) => device !== newer);
        await edit(others[0]!, 0);
        await converge(f);
        const sharing = (device: Device) => share(device.kind, writer);
        for (const device of f.devices) {
          const problems = [
            ...(KINDS[device.kind].icloud && KINDS[writer].icloud ? [device.rt.device.sync.problem] : []),
            ...(KINDS[device.kind].relay && KINDS[writer].relay ? [device.rt.device.relay.problem] : []),
          ];
          if (sharing(device)) expect(problems, device.name).toContain("newer-app");
        }
        const reader = f.devices.find((device) => KINDS[device.kind].relay)!;
        const files = [...(KINDS[writer].icloud ? icloudFiles(f) : []), ...(KINDS[writer].relay ? await relayFiles(reader) : [])];
        const kept = files.filter((file) => file.device === id && file.name === "learning-2026-12.jsonl");
        expect(kept.map((file) => file.text)).toEqual(kept.map(() => text));
        expect(kept).toHaveLength((KINDS[writer].icloud ? 1 : 0) + (KINDS[writer].relay ? 1 : 0));
        const held = await Promise.all(f.devices.map(async (device) => (await device.rt.db.all("SELECT kind, key, updated_at FROM user_row ORDER BY kind, key")).length));
        expect(new Set(held).size).toBe(1);
      });
    });
  }

  for (const writer of ALL_KINDS.filter((kind) => KINDS[kind].relay)) {
    it(`written by the ${KINDS[writer].name} on the relay in an envelope this app doesn't know: \`newer-app\` wherever read, overwritten by nobody`, async () => {
      await within(await fleet(), async (f) => {
        await gather(f, ALL_KINDS);
        const newer = f.devices.find((device) => device.kind === writer)!;
        const path = await putNewerEnvelope(f, newer, "learning-2026-12.jsonl", '{"v":1}\n');
        const version = await versionAt(f, path);
        await edit(f.devices.find((device) => device !== newer)!, 0);
        await converge(f);
        for (const device of f.devices.filter((one) => one !== newer && KINDS[one.kind].relay)) expect(device.rt.device.relay.problem, device.name).toBe("newer-app");
        expect(await versionAt(f, path)).toBe(version);
      });
    });
  }

  it("W1 a: the Android's month file in a newer envelope, an iPhone on both holding a rating of it: 0 carry writes, also with the Android removed", async () => {
    await within(await fleet(), async (f) => {
      await gather(f, ["iphone-both", "android"]);
      const [phone, android] = f.devices as [Device, Device];
      await rateCard(android.rt, android.rt.learning.notes[0]!.id, 3, 4000);
      await converge(f);
      const name = eventFileName(eventMonth(f.world.clock.now()));
      const path = await putNewerEnvelope(f, android, name, '{"v":1}\n');
      const version = await versionAt(f, path);
      const mark = markOf({ device: android.rt.device.deviceId, name });
      for (const removed of [false, true]) {
        if (removed) await f.retire(android);
        for (let round = 0; round < 3; round++) {
          for (const device of f.devices) await device.sync();
          f.world.clock.advance(HOUR);
        }
        expect(await versionAt(f, path), removed ? "with the Android removed" : "with the Android in use").toBe(version);
        // Not marked read at its version: read again at every sync, until an update reads it.
        expect(phone.rt.device.relay.problem).toBe("newer-app");
        expect(phone.rt.device.relay.read[mark]).not.toBe(String(version));
      }
    });
  });
});
