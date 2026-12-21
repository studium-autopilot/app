import { describe, expect, it } from "vitest";
import { base64url } from "@studium-autopilot/connector/client";
import type { SpaceSecret } from "@studium-autopilot/relay";
import { memorySecretStore } from "../../native/credentials";
import { NO_STANDING, relayKeychain } from "./keychain";

const SPACE: SpaceSecret = {
  space: "space-1",
  slot: "slot-1",
  token: base64url(new Uint8Array(32).fill(7)),
  key: new Uint8Array(32).fill(3),
};
const S = base64url(SPACE.key);

describe("the relay's Keychain items", () => {
  it("hold the space with S and T in `relay.space` only, and read back nothing malformed", async () => {
    const store = memorySecretStore();
    const keychain = relayKeychain(store);
    await keychain.saveSpace(SPACE);
    expect(await keychain.space()).toEqual(SPACE);
    for (const bad of [
      { v: 2, space: "space-1", slot: "slot-1", token: SPACE.token, key: S },
      { v: 1, space: "space/1", slot: "slot-1", token: SPACE.token, key: S },
      { v: 1, space: "space-1", slot: "slot-1", token: "short", key: S },
      { v: 1, space: "space-1", slot: "slot-1", token: SPACE.token, key: base64url(new Uint8Array(16)) },
    ]) {
      await store.set("relay.space", JSON.stringify(bad));
      expect(await keychain.space()).toBeNull();
    }
    await store.set("relay.space", "{");
    expect(await keychain.space()).toBeNull();
  });

  it("keeps a device to delete without S, at most eight, and lets one go once deleted", async () => {
    const store = memorySecretStore();
    const keychain = relayKeychain(store);
    for (let i = 0; i < 10; i++) {
      await keychain.saveSpace({ ...SPACE, slot: `slot-${i}` });
      await keychain.markForDeletion();
    }
    expect([await keychain.space(), await store.get("relay.standing")]).toEqual([null, null]);
    const pending = await keychain.pendingDeletions();
    expect(pending.map((one) => one.slot)).toEqual([
      "slot-2",
      "slot-3",
      "slot-4",
      "slot-5",
      "slot-6",
      "slot-7",
      "slot-8",
      "slot-9",
    ]);
    expect((await store.get("relay.delete"))?.includes(S)).toBe(false);
    for (const one of pending) await keychain.deleted(one);
    expect(await store.get("relay.delete")).toBeNull();
    // An item this app can't read goes too, never left for a later install.
    await store.set("relay.space", "{");
    await keychain.markForDeletion();
    expect([await store.get("relay.space"), await keychain.pendingDeletions()]).toEqual([null, []]);
  });

  it("queues a device once, also when the store refused to drop the item after queuing it and the clearing runs again", async () => {
    const store = memorySecretStore();
    const keychain = relayKeychain(store);
    await keychain.saveSpace(SPACE);
    // Windows refuses the vault's next write (a scanner holding the file): the device is queued, the item stays.
    let refuse = true;
    const flaky = relayKeychain({
      ...store,
      delete: async (key) => {
        if (refuse && key === "relay.space") throw new Error("EPERM: operation not permitted, rename");
        return store.delete(key);
      },
    });
    await expect(flaky.markForDeletion()).rejects.toThrow(/EPERM/);
    refuse = false;
    await flaky.markForDeletion();
    expect([await keychain.space(), (await keychain.pendingDeletions()).map((one) => one.slot)]).toEqual([
      null,
      ["slot-1"],
    ]);
  });

  it("keeps what the server said of one credential only: another slot or space starts without it", async () => {
    const keychain = relayKeychain(memorySecretStore());
    const standing = { pausedUntil: 5, writesPausedUntil: 7, removed: true };
    await keychain.saveStanding(SPACE, standing);
    expect(await keychain.standing(SPACE)).toEqual(standing);
    expect(await keychain.standing({ ...SPACE, slot: "slot-2" })).toEqual(NO_STANDING);
    expect(await keychain.standing({ ...SPACE, space: "space-2" })).toEqual(NO_STANDING);
  });
});
