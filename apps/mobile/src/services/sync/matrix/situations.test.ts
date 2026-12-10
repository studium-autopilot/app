/**
 * The cross-platform matrix, situations (the design's §5.4-§5.6, §5.9): edits on two devices while both are offline; a database
 * restored with one id on a second device, the old one gone or both in use (docs/sync.md › One id on two devices); a reinstall, where
 * a relay item an earlier install left is never used; and a newcomer after "Alle Geräte trennen und neu verbinden" or after the
 * student deleted the app's iCloud data, where a retired iCloud device's ratings stay on the devices that hold them.
 */
import { describe, expect, it } from "vitest";
import { authorizationOf } from "@studium-autopilot/relay";
import { relayKeychain } from "../../relay/keychain";
import { converge, deleteTodo, edit, FIRST_TODO, type Edited } from "./testing/converge";
import { fleet, KINDS, type Device, type DeviceKind, type Fleet } from "./testing/fleet";
import { ended, gather, madeBy, sameRows, share, type Played } from "./testing/scenario";
import { because, target, type Unit } from "./testing/units";

/** Runs `body` on a new fleet and closes it. */
async function within<T>(body: (f: Fleet) => Promise<T>): Promise<T> {
  const f = await fleet();
  try {
    return await body(f);
  } finally {
    await f.close();
  }
}

/** Every device holds every event any device holds, each once, and the same cards. */
function everyRating(played: Played, units: readonly Unit[]): void {
  const all = [...new Set([...played.end.held.values()].flatMap((one) => one.events))].sort();
  const [first] = [...played.end.held.values()];
  for (const [name, one] of played.end.held) {
    expect(one.events, because(units, `${name} holds every rating`)).toEqual(all);
    expect(one.cards, because(units, `${name}'s cards`)).toEqual(first!.cards);
  }
}

describe("edits on two devices while both are offline, then both online", () => {
  const cases: [DeviceKind, DeviceKind][] = [["iphone-both", "android"], ["windows", "android"], ["ipad-icloud", "iphone-both"], ["ipad-icloud", "android"]];
  for (const [a, b] of cases) {
    const units: Unit[] = share(a, b) ? [] : ["U-carry"];
    describe(`${KINDS[a].name} and ${KINDS[b].name}`, () => {
      let played: Played | null = null;
      it("sync nothing while offline, then end the same", async () => {
        played = await within(async (f) => {
          const maker = await gather(f, share(a, b) ? [a, b] : [a, "iphone-both", b]);
          const [one, two] = [f.devices[0]!, f.devices.at(-1)!];
          one.online = two.online = false;
          const edited = new Map<string, Edited>([[one.name, await edit(one, 0)], [two.name, await edit(two, 1)]]);
          await deleteTodo(two, FIRST_TODO);
          for (const device of [one, two]) {
            const outcomes = Object.values(await device.sync());
            expect(outcomes.map((outcome) => outcome?.kind)).toEqual(outcomes.map(() => "unavailable"));
            if (KINDS[device.kind].relay) expect(device.rt.device.relay.problem).toBe("offline");
          }
          one.online = two.online = true;
          return ended(f, maker, edited);
        });
        sameRows(played);
      });
      target(units, "each holds the other's ratings and undo, and the same cards", () => everyRating(played!, units));
    });
  }
});

describe("one id on two devices: a database restored onto another device", () => {
  const pairs: { kinds: DeviceKind[]; restored: number; through: string }[] = [
    { kinds: ["iphone-both", "ipad-icloud"], restored: 1, through: "an iPad through iCloud" },
    { kinds: ["iphone-both", "android"], restored: 1, through: "an Android through the relay" },
  ];
  for (const { kinds, restored, through } of pairs) {
    it(`${through}, the old one gone: converges; a relay device is \`no-key\` until it joins by a code`, async () => {
      const played = await within(async (f) => {
        const maker = await gather(f, kinds);
        const old = f.devices[restored]!;
        await edit(old, restored);
        await old.sync();
        const copy = await f.restore(old);
        await f.retire(old);
        // Only a kind with the device marker tells the copy from the old one at launch (docs/sync.md › A database in another container).
        expect(copy.rt.device.deviceId === old.rt.device.deviceId).toBe(!KINDS[copy.kind].marker);
        await copy.sync();
        if (KINDS[copy.kind].relay) {
          expect(copy.rt.device.relay.problem).toBe("no-key");
          await f.join(copy, maker!.device);
        }
        return ended(f, maker, new Map([[copy.name, await edit(copy, 2)]]));
      });
      sameRows(played);
      everyRating(played, []);
    });

    it(`${through}, both in use: exactly one takes a new id, and no rating is lost or doubled`, async () => {
      let shared = "";
      const played = await within(async (f) => {
        const maker = await gather(f, kinds);
        const old = f.devices[restored]!;
        const copy = await f.restore(old);
        shared = old.rt.device.deviceId;
        if (KINDS[copy.kind].relay) await f.join(copy, maker!.device);
        const edited = new Map<string, Edited>();
        for (const [at, device] of f.devices.entries()) edited.set(device.name, await edit(device, at));
        return ended(f, maker, edited);
      });
      const ids = played.devices.map((device) => device.id);
      expect(ids.filter((id) => id === shared)).toHaveLength(1);
      expect(new Set(ids).size).toBe(ids.length);
      sameRows(played);
      everyRating(played, []);
      const made = played.devices.flatMap((device) => madeBy(played, device.name));
      expect([...played.end.held.values()][0]!.events).toEqual(expect.arrayContaining(made));
    });
  }

  it("two Androids restored from one backup, the old one still in use: two new ids, and no rating is lost or doubled", async () => {
    let oldId = "";
    const played = await within(async (f) => {
      const maker = await gather(f, ["iphone-both", "android"]);
      const old = f.devices[1]!;
      await edit(old, 1);
      await old.sync();
      oldId = old.rt.device.deviceId;
      // Both from the same backup: nothing happened on the old one between the two copies.
      const copies = [await f.restore(old), await f.restore(old)];
      for (const copy of copies) {
        await copy.sync();
        expect(copy.rt.device.relay.problem).toBe("no-key");
        await f.join(copy, maker!.device);
      }
      const edited = new Map<string, Edited>();
      for (const [at, device] of f.devices.entries()) edited.set(device.name, await edit(device, at + 2));
      return ended(f, maker, edited);
    });
    const ids = played.devices.map((device) => device.id);
    expect(ids.filter((id) => id === oldId)).toHaveLength(1);
    expect(new Set(ids).size).toBe(ids.length);
    sameRows(played);
    everyRating(played, []);
  });
});

describe("a reinstall", () => {
  for (const kind of ["iphone-both", "android", "windows"] as const) {
    it(`${KINDS[kind].name}: the earlier install's relay item is never used; it joins by a code and converges`, async () => {
      await within(async (f) => {
        const maker = await gather(f, kind === "iphone-both" ? [kind, "android"] : ["iphone-both", kind]);
        const old = f.devices.find((device) => device.kind === kind)!;
        const other = f.devices.find((device) => device !== old)!;
        await edit(old, 0);
        await converge(f);
        const left = await relayKeychain(old.rt.deps.secrets).space();
        const from = f.world.sent.length;
        const fresh = await f.reinstall(old);
        // The welcome's first sync, then the cleanup at launch: the earlier install's relay stays off and its device goes.
        expect((await fresh.sync()).relay).toEqual({ kind: "skipped" });
        await fresh.rt.deps.relay?.cleanUp?.();
        const members = await other.rt.deps.relaySetup!.members(null);
        await f.join(fresh, maker!.device.kind === kind ? other : maker!.device);
        const end = await ended(f, null, new Map());
        const used = f.world.sent.slice(from).filter((request) => request.headers.authorization === authorizationOf(left!));
        // iOS keeps the item and deletes its device on the server; Android and Windows start without one (a ghost slot stays).
        expect(used.map((request) => request.method)).toEqual(KINDS[kind].icloud ? ["DELETE"] : []);
        expect(members.kind === "members" ? members.members.length : null).toBe(KINDS[kind].icloud ? 1 : 2);
        sameRows(end);
        everyRating(end, []);
      });
    });
  }
});

describe("a newcomer", () => {
  let reconnected: Played | null = null;
  let wiped: Played | null = null;

  it("after \"Alle Geräte trennen und neu verbinden\" on the iPhone, the PC not reconnected: gets every row", async () => {
    reconnected = await within(async (f) => {
      const maker = await gather(f, ["iphone-both", "android", "windows"]);
      const edited = new Map<string, Edited>();
      for (const [at, device] of f.devices.entries()) edited.set(device.name, await edit(device, at));
      await converge(f);
      const [phone, android, pc] = f.devices as [Device, Device, Device];
      await f.retire(pc);
      expect(await f.reconnect(phone)).toBe("ok");
      await android.sync();
      expect(android.rt.device.relay.problem).toBe("removed");
      await f.join(android, phone);
      const newcomer = await f.add("android");
      await f.join(newcomer, phone);
      return ended(f, maker, edited);
    });
    sameRows(reconnected);
  });

  target(["U-carry"], "after \"Alle Geräte trennen und neu verbinden\": gets the ratings of the PC that wasn't reconnected", () => {
    const pc = madeBy(reconnected!, "PC");
    expect(pc.length).toBeGreaterThan(0);
    const holds = new Set(reconnected!.end.held.get("Android 2")!.events);
    expect(pc.filter((id) => !holds.has(id)), because(["U-carry"], "the PC's ratings the newcomer lacks")).toEqual([]);
  });

  it("after the student deleted the app's iCloud data, an iPad no longer in use: gets every row", async () => {
    wiped = await within(async (f) => {
      const maker = await gather(f, ["iphone-both", "ipad-icloud", "ipad-icloud"]);
      const edited = new Map<string, Edited>();
      for (const [at, device] of f.devices.entries()) edited.set(device.name, await edit(device, at));
      await converge(f);
      await f.retire(f.devices[2]!);
      for (const path of [...f.icloud.files.keys()]) f.icloud.remove(path.split("/")[0]!, path.split("/")[1]!);
      await f.add("ipad-icloud", { name: "iPad 3" });
      return ended(f, maker, edited);
    });
    sameRows(wiped);
  });

  it("after the student deleted the app's iCloud data: gets the ratings of the iPad no longer in use, which the others carried back", () => {
    // Its months come back to iCloud as carriers' copies (docs/sync.md › Carrying, rule 4), which the newcomer on iCloud alone reads.
    const gone = madeBy(wiped!, "iPad 2");
    expect(gone.length).toBeGreaterThan(0);
    for (const name of ["iPhone", "iPad", "iPad 3"]) {
      const holds = new Set(wiped!.end.held.get(name)!.events);
      expect(gone.filter((id) => !holds.has(id)), `the retired iPad's ratings ${name} lacks`).toEqual([]);
    }
  });
});
