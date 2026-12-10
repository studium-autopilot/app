/**
 * The cross-platform matrix, a lone space against its cap (the design's §5.14; docs/relay.md › Limits): a device with two heavy
 * years alone in its space fills the first MB with its state file and its newest months, newest first, and nothing of another
 * folder; the rest goes up once a second device joins.
 */
import { describe, expect, it } from "vitest";
import { eventFileName, eventMonth, STATE_FILE } from "@studium-autopilot/core";
import { converge } from "./testing/converge";
import { copiesOf, counted, relayFiles, relayUsage } from "./testing/files";
import { fleet } from "./testing/fleet";
import { heavyHistory, logAsOwn } from "./testing/history";

const MB = 1_000_000;

describe("a lone space", () => {
  it("one device with two heavy years alone: its state file, then its newest months, up to the first MB; the rest once a second joins", async () => {
    const f = await fleet();
    try {
      const phone = await f.add("iphone-both");
      await f.start(phone, false);
      const id = phone.rt.device.deviceId;
      const events = heavyHistory([{ id, share: 1 }], 2).get(id)!;
      await logAsOwn(phone, events);
      await phone.sync();
      expect(phone.rt.device.relay.problem).toBe("full");
      const alone = await relayFiles(phone);
      const months = [...new Set(events.map((event) => eventMonth(event.t)))].sort().reverse();
      const up = alone.map((file) => file.name);
      expect(up).toContain(STATE_FILE);
      expect(alone.every((file) => file.device === id)).toBe(true);
      // The months that went up are the newest ones, without a gap.
      const monthsUp = months.filter((month) => up.includes(eventFileName(month)));
      expect(monthsUp).toEqual(months.slice(0, monthsUp.length));
      expect(monthsUp.length).toBeLessThan(months.length);
      expect((await relayUsage(f)).bytes).toBeLessThanOrEqual(MB);
      const android = await f.add("android");
      await f.join(android, phone);
      await converge(f);
      expect(counted(copiesOf(await relayFiles(phone), events))).toEqual({ missing: 0, doubled: 0, misplaced: 0 });
      expect(phone.rt.device.relay.problem).toBe(null);
    } finally {
      await f.close();
    }
  }, 120_000);
});
