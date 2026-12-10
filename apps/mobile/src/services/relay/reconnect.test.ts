/**
 * "Alle Geräte trennen und neu verbinden" (`setup.ts`, the keeper's `reconnect`): the new space comes first, so a setup that fails
 * leaves the old space, its secret, the switch and the other devices as they were. Before, the old space was deleted first and a
 * failed setup left the student with no space at all.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { closeStores, relayStore, type RelayStore } from "./testing/relayStores";
import { relayWorld, type RelayWorld } from "./testing/relayWorld";

beforeEach(() => void vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] }));
afterEach(async () => {
  await closeStores();
  vi.useRealTimers();
});

async function pair(world: RelayWorld): Promise<[RelayStore, RelayStore]> {
  const phone = await relayStore(world);
  expect(await phone.store.actions.setUpRelay("iPhone")).toEqual({ kind: "ok" });
  const issued = await phone.store.actions.issueRelayCode("iPhone");
  if (issued.kind !== "code") throw new Error(issued.reason);
  const pad = await relayStore(world);
  expect(await pad.store.actions.joinRelay(issued.code, "iPad")).toEqual({ kind: "joined", by: "iPhone" });
  await Promise.all([phone.store.sync(), pad.store.sync()]);
  return [phone, pad];
}

describe("reconnecting every device", () => {
  it("keeps the old space, its secret and the switch when the new one can't be set up", async () => {
    const world = await relayWorld();
    const [phone, pad] = await pair(world);
    const old = await phone.space();
    // The space's creation is refused (the relay takes no new devices today), the old space is still there to delete.
    await world.fake.rows("UPDATE relay_brake SET step = 1, until = ?1, reasons = 'test' WHERE id = 1", world.clock.now() + 3_600_000);
    world.clock.advance(60_000);
    expect(await phone.store.actions.reconnectRelay("iPhone")).toMatchObject({ kind: "failed", reason: "new-devices" });
    expect((await phone.space())?.space).toBe(old?.space);
    expect(phone.store.getSnapshot().settings.relay).toMatchObject({ on: true });
    expect(await world.fake.rows("SELECT id FROM relay_space")).toEqual([{ id: old?.space }]);
    await pad.store.sync();
    expect(pad.store.getSnapshot().settings.relay.problem).toBeNull();
  });
});
