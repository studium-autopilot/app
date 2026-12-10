/**
 * The cross-platform matrix, a lack a guard holds back (docs/sync.md › Carrying › Guards): a device rates through one backend
 * alone and is gone, and a new carrier on both reads its file on the other backend whole without that rating while the gone
 * device's `state.json` is still listed there, so the copy waits the gone device's hour. Nothing reads that file again (it never
 * changes), so the carrier keeps the lack until the write goes out, and the latest rating reaches every device in either order
 * the carrier reads its backends in (UB-1; U-backends).
 */
import { describe, expect } from "vitest";
import { rateCard } from "../../learningLog";
import { turnRelayOff } from "../../relay/setup";
import { runSync } from "../runSync";
import { converge } from "./testing/converge";
import { fleet, type Device, type DeviceKind, type Fleet } from "./testing/fleet";
import { gather } from "./testing/scenario";
import { because, target, type Unit } from "./testing/units";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const UNITS: readonly Unit[] = ["U-backends"];

const ids = async (device: Device) => (await device.rt.db.all<{ id: string }>("SELECT id FROM learning_event ORDER BY id")).map((row) => row.id);

interface Gone {
  /** The fleet besides the device that leaves (an iPhone on both, the space's maker); the second device is the relay's. */
  others: readonly DeviceKind[];
  /** How the device stops writing one backend. */
  leave(device: Device): Promise<void>;
  /** The new carrier's first syncs, in its order (`gone`: the gone device's id). */
  first(f: Fleet, iphone: Device, android: Device, gone: string): Promise<void>;
  /** The fleet syncs once more before the device is gone (it reads its files back). */
  settled?: boolean;
}

/**
 * The device rates and all converge, then `leave` takes one backend away, it rates again through the other alone and is gone. A
 * new iPhone on both syncs in `first`'s order; then hourly syncs, and the month over. Every device gets the latest rating, and the
 * gone device's own iCloud files stay as it left them.
 */
async function heldBack({ others, leave, first, settled = false }: Gone): Promise<void> {
  const f = await fleet();
  try {
    await gather(f, ["iphone-both", ...others]);
    const [device, android] = f.devices as [Device, Device];
    const card = device.rt.learning.notes[0]!.id;
    await rateCard(device.rt, card, 3, 4000);
    await converge(f);
    await leave(device);
    const before = await ids(device);
    await rateCard(device.rt, card, 4, 5000);
    await device.sync();
    const latest = (await ids(device)).filter((id) => !before.includes(id));
    expect(latest).toHaveLength(1);
    const gone = device.rt.device.deviceId;
    const own = () => [...f.icloud.files].filter(([path]) => path.startsWith(`${gone}/learning-`)).map(([path, file]) => [path, file.version]);
    const held = own();
    if (settled) await converge(f);
    await f.retire(device);
    const iphone = await f.add("iphone-both", { name: "iPhone 2" });
    await first(f, iphone, android, gone);
    // The gone device's hour on the backend that lists its `state.json`, the current month's spacing, then the month over.
    for (let hour = 0; hour < 3; hour++, f.world.clock.advance(HOUR)) await converge(f);
    f.world.clock.advance(40 * DAY);
    await converge(f);
    expect(own(), because(UNITS, "the gone device's own iCloud files are as it left them")).toEqual(held);
    for (const one of f.devices) expect(await ids(one), because(UNITS, `${one.name} holds the gone device's latest rating`)).toContain(latest[0]);
  } finally {
    await f.close();
  }
}

/** The carrier syncs iCloud first (its relay off until it joins), then joins by the Android's code: no listing behind. */
const iCloudFirst: Gone["first"] = async (f, iphone, android) => {
  await iphone.sync();
  await f.join(iphone, android);
  await iphone.sync();
};

/** The carrier joins and syncs the relay first, its iCloud listing behind the gone device's folder for three hours (P1's order). */
const relayFirst: Gone["first"] = async (f, iphone, android, gone) => {
  await f.join(iphone, android);
  await runSync(iphone.rt, iphone.rt.deps.relay!, null, "relay");
  for (let sync = 0; sync < 3; sync++, f.world.clock.advance(HOUR)) await runSync(iphone.rt, f.icloud.backend({ behind: (file) => file.device === gone }));
};

describe("a lack the gone device's hour holds back is kept until the copy goes", () => {
  target(UNITS, "F1, P1 with the carrier's iCloud read first: its relay switched off, the Android gets its latest rating", () =>
    heldBack({
      others: ["android"],
      leave: async (device) => {
        expect(await turnRelayOff(device.rt)).toBe("deleted");
      },
      first: iCloudFirst,
    }),
  );

  target(UNITS, "F2, the mirror: on both with iCloud signed out, it rates through the relay; the iPad on iCloud alone gets it", () =>
    heldBack({
      others: ["android", "ipad-icloud"],
      leave: async (device) => {
        device.down.add("sync");
      },
      first: async (f, iphone, android) => {
        await f.join(iphone, android);
        await runSync(iphone.rt, iphone.rt.deps.relay!, null, "relay");
        await iphone.sync();
      },
      settled: true,
    }),
  );

  for (const [order, first] of [["iCloud first", iCloudFirst], ["relay first, iCloud behind", relayFirst]] as const) {
    target(UNITS, `F3, crash mid-leave (switched off offline, its deletion waiting, its slot still in the space), ${order}: the Android gets it`, () =>
      heldBack({
        others: ["android"],
        leave: async (device) => {
          device.down.add("relay");
          expect(await turnRelayOff(device.rt)).toBe("waiting");
        },
        first,
      }),
    );
  }
});
