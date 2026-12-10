/**
 * The cross-platform matrix without an Apple device (the design's §5.3, R8): two PCs, two Androids, an Android and a PC. The first
 * makes the relay space through its own gate, `open`, with no iPhone anywhere; the other joins by its code, and both edit, rate
 * and take a rating back until nothing changes. The space is `open`, limited until an attested device joins: an iPhone that
 * joins later lifts that for good, a device without an attestation doesn't.
 */
import { describe, expect, it } from "vitest";
import { converge, edit, listDocuments } from "./testing/converge";
import { fleet, KINDS, type DeviceKind, type Fleet } from "./testing/fleet";
import { play, sameRows, type Played } from "./testing/scenario";

/** Runs `body` on a new fleet and closes it. */
async function within<T>(body: (f: Fleet) => Promise<T>): Promise<T> {
  const f = await fleet();
  try {
    return await body(f);
  } finally {
    await f.close();
  }
}

const classOf = async (f: Fleet) => (await f.world.fake.rows<{ class: string }>("SELECT class FROM relay_space")).map((row) => row.class);

const PAIRS: [DeviceKind, DeviceKind][] = [
  ["windows", "windows"],
  ["android", "android"],
  ["android", "windows"],
  ["windows", "android"],
];

describe("only devices without an attestation", () => {
  for (const [first, second] of PAIRS) {
    it(`${KINDS[first].name} starts through open, ${KINDS[second].name} joins: every row and rating on both, no iPhone`, async () => {
      await within(async (f) => {
        const played: Played = await play(f, [first, second]);
        expect(played.maker?.started, "the first device's own gate").toEqual({ via: "own-gate", ownGate: "ok" });
        expect(await classOf(f)).toEqual(["open"]);
        sameRows(played);
        const [a, b] = [...played.end.held.values()];
        expect(a?.events, "both hold every rating and undo").toEqual(b?.events);
        expect(a?.cards, "both hold the same cards").toEqual(b?.cards);
        // The first asks its gates in order (Android's `android-key` is off on the fake, so it moves on to `open`); the second asks
        // only its attestation kinds, for its join, which nothing lifts here.
        const asked = [...KINDS[first].gates, ...KINDS[second].gates.filter((gate) => gate !== "open")].map((kind) => JSON.stringify({ kind }));
        expect(f.world.sent.filter((request) => request.url.endsWith("/challenge")).map((request) => new TextDecoder().decode(request.body))).toEqual(asked);
      });
    });
  }

  it("an Android joining an open space leaves it open; an iPhone joining lifts its limits for good", async () => {
    await within(async (f) => {
      await play(f, ["windows", "android"]);
      expect(await classOf(f)).toEqual(["open"]);
      // Each device knows its space is `open` (its row says 24 hours alone), and knows it no more once an iPhone lifted it.
      expect(f.devices.map((device) => device.rt.device.relay.open)).toEqual([true, true]);
      const pc = f.devices[0]!;
      const phone = await f.add("iphone-both");
      await listDocuments(phone);
      await f.join(phone, pc);
      expect(await classOf(f)).toEqual(["attested"]);
      await converge(f);
      expect(f.devices.map((device) => device.rt.device.relay.open)).toEqual([false, false, false]);
      const later = await f.add("android");
      await f.join(later, pc);
      expect(await classOf(f)).toEqual(["attested"]);
      await converge(f);
      for (const [at, device] of f.devices.entries()) await edit(device, at);
      const end = await converge(f);
      const [held, ...others] = [...end.held.values()];
      for (const other of others) expect(other.rows).toEqual(held!.rows);
    });
  });
});
