import { describe, expect, it } from "vitest";
import { memorySecretStore } from "../../native/credentials";
import { connectorKeychain, type StoredLink } from "./keychain";

const link = (id: string): StoredLink => ({
  linkId: id,
  secret: `secret-${id}`,
  key: new Uint8Array(32).fill(id.length),
});

describe("the connector's Keychain items", () => {
  it("keeps the live link and reads it back", async () => {
    const keychain = connectorKeychain(memorySecretStore());
    expect(await keychain.link()).toBeNull();
    await keychain.saveLink(link("a"));
    expect(await keychain.link()).toEqual(link("a"));
  });

  it("moves a link to delete out of the live item, and a link made meanwhile survives its deletion", async () => {
    const keychain = connectorKeychain(memorySecretStore());
    await keychain.saveLink(link("a"));
    await keychain.markForDeletion(link("a"));
    expect(await keychain.link()).toBeNull();
    expect(await keychain.pendingDeletion()).toEqual(link("a"));
    await keychain.saveLink(link("bb"));
    await keychain.deleted();
    expect(await keychain.pendingDeletion()).toBeNull();
    expect(await keychain.link()).toEqual(link("bb"));
  });

  it("drops the live link without touching one that waits to be deleted", async () => {
    const keychain = connectorKeychain(memorySecretStore());
    await keychain.markForDeletion(link("a"));
    await keychain.saveLink(link("bb"));
    await keychain.dropLink();
    expect(await keychain.link()).toBeNull();
    expect(await keychain.pendingDeletion()).toEqual(link("a"));
  });

  it("reads an item it doesn't recognise as none", async () => {
    const store = memorySecretStore();
    const keychain = connectorKeychain(store);
    for (const text of [
      "not json",
      JSON.stringify({ v: 2, id: "a", secret: "s", key: "A".repeat(43) }),
      JSON.stringify({ v: 1, id: "a", secret: "s", key: "AAAA" }),
    ]) {
      await store.set("connector.link", text);
      expect(await keychain.link()).toBeNull();
    }
  });
});
