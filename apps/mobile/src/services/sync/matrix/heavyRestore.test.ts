/**
 * The cross-platform matrix, heavy history and a restore (docs/sync.md › A database in another container): the four devices of
 * `heavy.test.ts` settle three heavy years, then the iPhone's backup goes onto a new iPhone, which takes a new id at launch and
 * writes its history anew under it, through iCloud and, once it joined by a code, the relay. Every rating must reach every
 * device and stay on each backend, only the old iPhone's twice (its folder and the new one's), inside the relay's caps.
 */
import { describe, expect, it } from "vitest";
import type { LearningEvent } from "@studium-autopilot/core";
import { days } from "./testing/converge";
import { copiesOf, icloudFiles, relayFiles, relayUsage } from "./testing/files";
import { fleet, type Device } from "./testing/fleet";
import { heavyHistory, logAsOwn } from "./testing/history";

const MB = 1_000_000;
const HEAVY_RESTORE_MS = 300_000;

describe("three heavy years on four devices, then the iPhone restored onto a new one", () => {
  it("every rating reaches every device and stays on each backend, the old iPhone's twice, inside the relay's caps", async () => {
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
      const before = await days(f, 8);
      const settled = await relayUsage(f);
      const old = phone.rt.device.deviceId;
      const copy = await f.restore(phone);
      await f.retire(phone);
      expect(copy.rt.device.deviceId).not.toBe(old);
      const android = devices[2]!;
      await f.join(copy, android);
      const after = await days(f, 12);
      const events: LearningEvent[] = [...history.values()].flat();
      const usage = await relayUsage(f);
      console.log(JSON.stringify({ heavyRestore: { before: { ...before, relayMB: settled.bytes / MB, relayFiles: settled.files }, after: { ...after, relayMB: usage.bytes / MB, relayFiles: usage.files } } }));
      const everyone = [copy, ...devices.slice(1)];
      for (const device of everyone) {
        const ids = new Set((await device.rt.db.all<{ id: string }>("SELECT id FROM learning_event")).map((row) => row.id));
        expect(events.filter((event) => !ids.has(event.id)).length, device.name).toBe(0);
      }
      for (const [backend, copies] of [["iCloud", copiesOf(icloudFiles(f), events)], ["relay", copiesOf(await relayFiles(android), events)]] as const) {
        const twice = new Set(copies.doubled);
        expect([copies.missing.length, copies.misplaced.length], backend).toEqual([0, 0]);
        // Only the old iPhone's ratings are twice: in its folder and in the new id's, as after a sync's rename.
        expect(events.filter((event) => twice.has(event.id)).every((event) => event.device === old), backend).toBe(true);
        expect(copies.copies, backend).toBeLessThanOrEqual(events.length + history.get(old)!.length);
      }
      expect(usage.bytes).toBeLessThan(8 * MB);
      expect(usage.files).toBeLessThanOrEqual(400);
      expect(after.devicePuts).toBeLessThanOrEqual(40);
      expect(after.spacePuts).toBeLessThanOrEqual(100);
      expect(everyone.flatMap((device) => [device.rt.device.relay.problem, ...(device.kind === "iphone-both" ? [device.rt.device.sync.problem] : [])])).toEqual([null, null, null, null, null, null]);
    } finally {
      await f.close();
    }
  }, HEAVY_RESTORE_MS);
});
