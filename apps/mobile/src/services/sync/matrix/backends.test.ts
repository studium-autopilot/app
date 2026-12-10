/**
 * The cross-platform matrix, a device's own iCloud file against a new carrier whose iCloud listing is behind it (docs/sync.md ›
 * Carrying): a device that writes iCloud and whose `state.json` is on the relay, because it left the relay (its switch off, or
 * Entfernen) or its relay writes waited, rates through iCloud alone and is gone before it reads its file back. A carrier writes
 * only copies, so whatever its listing shows, lacks or shows at an older version, it never writes over that device's own file,
 * and its latest rating reaches every device, the relay-only ones through a copy once the gone device had its hour there (P1,
 * P1b, P2, P3; U-backends).
 */
import { describe, expect } from "vitest";
import { rateCard } from "../../learningLog";
import { relayKeychain } from "../../relay/keychain";
import { removeRelayDevice } from "../../relay/devices";
import { turnRelayOff } from "../../relay/setup";
import type { SyncFile } from "../backend";
import { memoryCloud } from "../memoryCloud";
import { runSync } from "../runSync";
import { converge } from "./testing/converge";
import { fleet, type Device, type Fleet } from "./testing/fleet";
import { gather } from "./testing/scenario";
import { because, target, type Unit } from "./testing/units";

const HOUR = 3_600_000;
const UNITS: readonly Unit[] = ["U-backends"];

const ids = async (device: Device) => (await device.rt.db.all<{ id: string }>("SELECT id FROM learning_event ORDER BY id")).map((row) => row.id);

interface Gone {
  /** How the device stops writing the relay. */
  leave(f: Fleet, device: Device, android: Device): Promise<void>;
  /** What of the gone device's iCloud folder the carrier's listing leaves out (`gone`: its id). */
  behind(gone: string): (file: SyncFile) => boolean;
  /** P3: the carrier is on both before, reads the device's iCloud files, and signs in to another iCloud account and back. */
  readBefore?: boolean;
}

const folder = (gone: string) => (file: SyncFile) => file.device === gone;

/**
 * A device on both (the space's maker) and an Android; the device rates and all converge, so the relay holds its month. Then
 * `leave` takes its relay writes away, it rates again through iCloud alone and is gone. A new iPhone on both joins the relay by
 * the Android's code and syncs it first (or, `readBefore`, was there all along); its iCloud listing then stays behind the gone
 * device's files for three hours.
 */
async function goneAfter({ leave, behind, readBefore = false }: Gone): Promise<void> {
  const f = await fleet();
  try {
    await gather(f, ["iphone-both", "android"]);
    const [device, android] = f.devices as [Device, Device];
    const card = device.rt.learning.notes[0]!.id;
    const early = readBefore ? await f.add("iphone-both", { name: "iPhone 2" }) : null;
    if (early) await f.join(early, android);
    await rateCard(device.rt, card, 3, 4000);
    await converge(f);
    if (early) await runSync(early.rt, memoryCloud("icloud-2").backend());
    await leave(f, device, android);
    const before = await ids(device);
    await rateCard(device.rt, card, 4, 5000);
    await device.sync();
    const latest = (await ids(device)).filter((id) => !before.includes(id));
    expect(latest).toHaveLength(1);
    const gone = device.rt.device.deviceId;
    const own = () => [...f.icloud.files].filter(([path]) => path.startsWith(`${gone}/`) && !path.includes("/carried-")).map(([path, file]) => [path, file.version]);
    const held = own();
    await f.retire(device);
    const iphone = early ?? (await f.add("iphone-both", { name: "iPhone 2" }));
    if (!early) {
      await f.join(iphone, android);
      await runSync(iphone.rt, iphone.rt.deps.relay!, null, "relay");
    }
    for (let sync = 0; sync < 3; sync++, f.world.clock.advance(HOUR)) {
      await runSync(iphone.rt, f.icloud.backend({ behind: behind(gone) }));
    }
    expect(own(), because(UNITS, "the gone device's own iCloud files are as it left them")).toEqual(held);
    // Its `state.json` stays on the relay, so a carrier gives it its hour there before the copy goes up.
    await converge(f);
    f.world.clock.advance(HOUR);
    await converge(f);
    expect(own(), because(UNITS, "the gone device's own iCloud files are as it left them, caught up")).toEqual(held);
    for (const one of f.devices) expect(await ids(one), because(UNITS, `${one.name} holds the gone device's latest rating`)).toContain(latest[0]);
  } finally {
    await f.close();
  }
}

const switchedOff: Gone["leave"] = async (_, device) => {
  expect(await turnRelayOff(device.rt)).toBe("deleted");
};

describe("a device that wrote iCloud, gone before it read its file back, and a new carrier whose iCloud listing is behind it", () => {
  target(UNITS, "P1, its relay switched off (its files stay in the space): its iCloud file isn't written over, its latest rating stays", () =>
    goneAfter({ leave: switchedOff, behind: folder }),
  );

  target(UNITS, "P1, removed with Entfernen on the Android: its iCloud file isn't written over, its latest rating stays", () =>
    goneAfter({
      leave: async (_, device, android) => {
        const space = await relayKeychain(device.rt.deps.secrets).space();
        expect((await removeRelayDevice(android.rt, space!.slot)).kind).toBe("ok");
      },
      behind: folder,
    }),
  );

  target(UNITS, "P1b, as P1 with the listing showing its state file but not its month: its iCloud file isn't written over", () =>
    goneAfter({ leave: switchedOff, behind: (gone) => (file) => file.device === gone && file.name !== "state.json" }),
  );

  target(UNITS, "P2, on both with its relay writes waiting (its relay down): its iCloud file isn't written over, its latest rating stays", () =>
    goneAfter({
      leave: async (_, device) => {
        device.down.add("relay");
      },
      behind: folder,
    }),
  );

  target(UNITS, "P3, a carrier that read its iCloud files, then another iCloud account and back, its listing behind: not written over", () =>
    goneAfter({
      leave: async (_, device) => {
        device.down.add("relay");
      },
      behind: folder,
      readBefore: true,
    }),
  );
});
