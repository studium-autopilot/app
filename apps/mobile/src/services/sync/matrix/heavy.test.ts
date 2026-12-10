/**
 * The cross-platform matrix, heavy history against the relay's caps (the design's §5.11 and §5.14; docs/relay.md › Limits): three
 * heavy years, 51,225 ratings, on four devices (the iPhone and the iPad on both backends, an Android, a PC), synced day after
 * day until nothing changes, the relay's daily PUT caps (40 a device, 100 a space) spreading the first uploads over days. Each
 * rating must end on every device, and once on each backend, in its own device's month file, under 8 MB on the relay. And a lone
 * * space: `lone.test.ts`.
 */
import { describe, expect, it } from "vitest";
import type { LearningEvent } from "@studium-autopilot/core";
import { days } from "./testing/converge";
import { copiesOf, counted, icloudFiles, relayFiles, relayUsage, type Copies } from "./testing/files";
import { fleet, type Device } from "./testing/fleet";
import { heavyHistory, logAsOwn } from "./testing/history";
import { because, target } from "./testing/units";

const MB = 1_000_000;
const HEAVY_MS = 120_000;

describe("three heavy years on four devices", () => {
  let result: {
    events: LearningEvent[];
    held: Map<string, number>;
    relay: Copies;
    icloud: Copies;
    usage: { bytes: number; files: number };
    synced: { days: number; devicePuts: number; spacePuts: number };
    problems: (string | null)[];
  } | null = null;
  const got = () => {
    if (!result) throw new Error("the heavy run failed: see its first case");
    return result;
  };

  it("sync day after day within the relay's caps: every device holds every rating", async () => {
    const f = await fleet();
    try {
      const phone = await f.add("iphone-both");
      expect(await f.start(phone, false)).toEqual({ via: "own-gate", ownGate: "ok" });
      const devices: Device[] = [phone];
      for (const [kind, name] of [["iphone-both", "iPad"], ["android", "Android"], ["windows", "PC"]] as const) {
        const device = await f.add(kind, { name });
        await f.join(device, phone);
        devices.push(device);
      }
      const shares = [0.4, 0.2, 0.2, 0.2];
      const history = heavyHistory(devices.map((device, at) => ({ id: device.rt.device.deviceId, share: shares[at]! })));
      for (const device of devices) await logAsOwn(device, history.get(device.rt.device.deviceId)!);
      const synced = await days(f, 8);
      const events = [...history.values()].flat();
      const held = new Map<string, number>();
      for (const device of devices) {
        const ids = new Set((await device.rt.db.all<{ id: string }>("SELECT id FROM learning_event")).map((row) => row.id));
        held.set(device.name, events.filter((event) => ids.has(event.id)).length);
      }
      const relay = await relayFiles(phone);
      result = {
        events, held, synced,
        relay: copiesOf(relay, events),
        icloud: copiesOf(icloudFiles(f), events),
        usage: await relayUsage(f),
        problems: devices.flatMap((device) => [device.rt.device.relay.problem, ...(device.kind === "iphone-both" ? [device.rt.device.sync.problem] : [])]),
      };
      console.log(JSON.stringify({ events: events.length, relayMB: result.usage.bytes / MB, relayFiles: result.usage.files, ...synced }));
    } finally {
      await f.close();
    }
    const { events, held, problems } = got();
    expect(events.length).toBe(51_225);
    expect(problems).toEqual(problems.map(() => null));
    expect([...held.values()]).toEqual([...held.values()].map(() => events.length));
  }, HEAVY_MS);

  it("the relay holds each rating once, in its own device's month file, under 8 MB and 400 files, within 40 PUTs a device and 100 a space a day", () => {
    const { relay, usage, synced } = got();
    expect(counted(relay)).toEqual({ missing: 0, doubled: 0, misplaced: 0 });
    // Every rating in the month files once: no copy anywhere else on the relay.
    expect(relay.copies).toBe(got().events.length);
    expect(usage.bytes).toBeLessThan(8 * MB);
    expect(usage.files).toBeLessThanOrEqual(400);
    expect(synced.devicePuts).toBeLessThanOrEqual(40);
    expect(synced.spacePuts).toBeLessThanOrEqual(100);
  });

  target(["U-carry"], "iCloud holds each rating once, in its own device's month file: the Android's and the PC's too", () => {
    const { icloud, events } = got();
    expect(counted(icloud), because(["U-carry"], "the ratings on iCloud")).toEqual({ missing: 0, doubled: 0, misplaced: 0 });
    expect(icloud.copies, because(["U-carry"], "the rating copies on iCloud")).toBe(events.length);
  });
});
